const AT_ONCE = 5;

/** Like Promise.all over the list, with only a few at a time. Keeps the order. */
export async function mapFewAtOnce<T, R>(list: T[], work: (entry: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(list.length);
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const index = next++;
      results[index] = await work(list[index]);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return results;
}
