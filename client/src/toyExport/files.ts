/** What exports are made with: the code built beside the app for them, and saving a file. */

const RUNTIME = `${import.meta.env.BASE_URL}toy-export/`;

export async function runtimeFile(name: string): Promise<Response> {
  const res = await fetch(`${RUNTIME}${name}`, { cache: 'no-cache' });
  const type = res.headers.get('Content-Type') ?? '';
  // A missing file comes back as the app's HTML page.
  if (!res.ok || type.includes('text/html')) throw new Error('The export runtime is missing from this build');
  return res;
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
