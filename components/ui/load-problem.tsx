import { Button } from "./button";
import { Notice } from "./notice";

/** In place of a page that could not be loaded. */
export function LoadProblem({ children, onRetry }: { children: string; onRetry: () => void }) {
  return (
    <Notice
      isProblem
      icon="warning"
      action={
        <Button look="second" onClick={onRetry}>
          Try again
        </Button>
      }
    >
      {children}
    </Notice>
  );
}
