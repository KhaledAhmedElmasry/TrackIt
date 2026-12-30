import { useSyncExternalStore } from "react";
import { isAppWaiting } from "@/lib/client/app-request";

const never = () => () => {};

/** Whether signing in goes on to Forgaya after. */
export const useAppWaiting = () => useSyncExternalStore(never, isAppWaiting, () => false);
