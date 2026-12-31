import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/page";

interface SignInFirstProps {
  title?: string;
  text: string;
}

/** In place of a page that belongs to an account. */
export function SignInFirst({ title = "Sign in first", text }: SignInFirstProps) {
  return (
    <EmptyState title={title} text={text}>
      <ButtonLink href="/login">Sign in</ButtonLink>
    </EmptyState>
  );
}

/** In place of a page that asks TMDB. */
export function KeyFirst() {
  return (
    <EmptyState title="A free TMDB key is missing" text="Titles and posters come from TMDB, with your own key.">
      <ButtonLink href="/profile">Open Settings</ButtonLink>
    </EmptyState>
  );
}
