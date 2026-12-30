import { ButtonLink } from "@/components/ui/button";

/** Home for someone who is not signed in. */
export function Welcome() {
  return (
    <div className="flex max-w-[640px] flex-col gap-5 py-8 md:py-16">
      <h1 className="font-bold text-[36px] leading-[1.1] tracking-[-0.8px] md:text-[52px]">Know which episode is next</h1>
      <p className="text-lg">
        Mark what you watch, keep a list of what you want to watch, and get a notification here when a new episode airs.
      </p>
      <div className="flex flex-wrap gap-3">
        <ButtonLink href="/signup">Create an account</ButtonLink>
        <ButtonLink href="/login" look="second">
          Sign in
        </ButtonLink>
      </div>
    </div>
  );
}
