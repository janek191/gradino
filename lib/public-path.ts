export function publicPath(file: string): string {
  const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
  return `${base}${file}`;
}
