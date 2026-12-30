/** Opens an address outside the site, in place of this page. */
export function leaveTo(address: string): void {
  window.location.replace(address);
}
