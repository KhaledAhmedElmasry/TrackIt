import { ButtonLink } from "@/components/ui/button";
import type { IconName } from "@/components/ui/icon";
import { EmptyState } from "@/components/ui/page";

/** In place of a page that belongs to an account. */
export function SignInFirst({ icon, text }: { icon: IconName; text: string }) {
  return (
    <EmptyState icon={icon} title="Sign in first" text={text}>
      <ButtonLink href="/login">Sign in</ButtonLink>
    </EmptyState>
  );
}
