/**
 * Stands between the browser and the site, and makes the site slow, broken or silent when
 * a test asks for it with a POST to /__rules.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DIRECT, SECURE_SITE, SITE } from "../addresses.ts";

export interface Rule {
  /** Which requests it is for. "write" is everything but GET. */
  method?: string;
  path?: string;
  /** How often it counts, and always when it is left out. */
  times?: number;
  /** Milliseconds before the site hears of it. */
  wait?: number;
  /** An answer instead of the one from the site. */
  status?: number;
  /** Cuts the connection: before the site hears of it, or after it did its work. */
  cut?: "before" | "after";
}

let rules: Rule[] = [];

const matches = (rule: Rule, method: string, path: string) =>
  rule.times !== 0 &&
  (!rule.path || rule.path === path) &&
  (!rule.method || rule.method === method || (rule.method === "write" && method !== "GET"));

const site = new URL(DIRECT);

const handle: http.RequestListener = (request, response) => {
  const parts: Buffer[] = [];
  request.on("data", (part) => parts.push(part));
  request.on("end", () => {
    const body = Buffer.concat(parts);
    const { method = "GET", url = "/", headers } = request;
    if (url === "/__ready") return response.end("ready");
    if (url === "/__rules") {
      rules = JSON.parse(body.toString());
      return response.end("ok");
    }

    const rule = rules.find((r) => matches(r, method, url.split("?")[0]));
    if (rule?.times) rule.times--;
    if (rule?.cut === "before") return request.socket.destroy();
    if (rule?.status) {
      const error = { code: "TEST", message: "Made up by the test" };
      response.writeHead(rule.status, { "Content-Type": "application/json" });
      return response.end(JSON.stringify({ success: false, error }));
    }

    setTimeout(() => {
      const forwarded = http.request(
        { host: site.hostname, port: site.port, method, path: url, headers: { ...headers, host: site.host } },
        (answer) => {
          if (rule?.cut === "after") return answer.on("end", () => request.socket.destroy()).resume();
          response.writeHead(answer.statusCode ?? 502, answer.headers);
          answer.pipe(response);
        }
      );
      forwarded.on("error", () => request.socket.destroy());
      forwarded.end(body);
    }, rule?.wait ?? 0);
  });
};

/** A certificate for localhost that only lives as long as the test. */
function makeCertificate() {
  const folder = mkdtempSync(join(tmpdir(), "browser-tests-"));
  const key = join(folder, "key.pem");
  const cert = join(folder, "cert.pem");
  const names = ["-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost"];
  const files = ["-keyout", key, "-out", cert];
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", ...names, ...files], {
    stdio: "ignore",
  });
  return { key: readFileSync(key), cert: readFileSync(cert) };
}

https.createServer(makeCertificate(), handle).listen(Number(new URL(SECURE_SITE).port));
http.createServer(handle).listen(Number(new URL(SITE).port));
