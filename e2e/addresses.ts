/** Where everything runs during the browser tests. All of it is on this computer. */
export const SITE = "http://localhost:3300";
export const SECURE_SITE = "https://localhost:3443";
export const DIRECT = "http://127.0.0.1:3200";
export const TMDB = "http://127.0.0.1:4010";

export const DATABASE = {
  uri: process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/",
  name: "trackit_browser_tests",
};

if (!/^mongodb:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(DATABASE.uri)) {
  throw new Error("TEST_MONGODB_URI has to be a MongoDB on this computer, such as mongodb://localhost:27017/");
}
