/** Gives the person a file, as a download. */
export function saveFile(name: string, file: Blob) {
  const link = document.createElement("a");
  const address = URL.createObjectURL(file);
  link.href = address;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // A browser may still be reading it when the press is over
  setTimeout(() => URL.revokeObjectURL(address), 60_000);
}
