import { LogoMark } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";

/** Home for someone who is not signed in. */
export function Welcome() {
  return (
    <div className="relative flex min-h-[440px] flex-col justify-end overflow-hidden rounded-stage px-6 py-7 raised md:min-h-[clamp(440px,64vh,680px)] md:px-11 md:py-[42px]">
      <span
        aria-hidden="true"
        className="absolute top-8 right-7 h-28 md:top-11 md:right-11 md:h-40 xl:top-1/2 xl:right-[7%] xl:h-[44%] xl:-translate-y-1/2 *:h-full *:w-auto"
      >
        <LogoMark />
      </span>
      <div className="relative max-w-[620px]">
        <h1 className="title-stage">Know which episode is next</h1>
        <p className="mt-4 max-w-[560px] md:text-lg">
          Mark what you watch, keep a list of what you want to watch, and get a notification here when a new episode airs.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink href="/signup">Create an account</ButtonLink>
          <ButtonLink href="/login" look="second">
            Sign in
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
