export const downloadBlobFile = (filename: string, blob: Blob) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

export const downloadTextFile = (filename: string, content: string, mimeType = "text/plain;charset=utf-8") => {
  downloadBlobFile(filename, new Blob([content], { type: mimeType }));
};

export const downloadJsonFile = (filename: string, data: unknown) => {
  downloadTextFile(filename, JSON.stringify(data, null, 2), "application/json;charset=utf-8");
};
