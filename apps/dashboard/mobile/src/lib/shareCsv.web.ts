const types = { csv: 'text/csv;charset=utf-8', json: 'application/json;charset=utf-8' } as const;

async function download(name: string, contents: string, format: keyof typeof types) {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new Error('File downloads are unavailable in this browser.');
  }
  // The browser gets a filename, not a path, from an untrusted form/list name.
  const stem = name.replace(/[^a-z0-9._ -]/gi, '-').slice(0, 100).replace(/^[ .-]+|[ .-]+$/g, '') || 'Lovat';
  const url = URL.createObjectURL(new Blob([contents], { type: types[format] }));
  const link = document.createElement('a');
  try {
    link.href = url;
    link.download = stem + '.' + format;
    link.hidden = true;
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    // Keep the URL alive until the browser can begin consuming the download.
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

export const shareCsv = (name: string, contents: string) => download(name, contents, 'csv');
export const shareJson = (name: string, contents: string) => download(name, contents, 'json');
