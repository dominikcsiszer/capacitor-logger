import { Transport, LogRecord } from "../types";
import { toLine } from "../format";
import { Filesystem, Directory } from "@capacitor/filesystem";

export interface FilesystemTransportOptions {
  directory?: keyof typeof Directory | Directory; // default: 'Data'
  basePath?: string; // default: 'logs/'
  baseName?: string; // default: 'app'
  extension?: string; // default: '.log'
  dailyRotate?: boolean; // default: true (app-YYYY-MM-DD.log)
}

function today(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function createFilesystemTransport(
  options: FilesystemTransportOptions = {}
): Transport {
  const dir = (options.directory ?? "Data") as Directory;
  const basePath = options.basePath ?? "logs/";
  const baseName = options.baseName ?? "app";
  const ext = options.extension ?? ".log";
  const rotate = options.dailyRotate ?? true;

  async function ensureFile(path: string) {
    try {
      await Filesystem.stat({ path, directory: dir });
    } catch {
      await Filesystem.writeFile({
        path,
        directory: dir,
        data: "",
        recursive: true,
      });
    }
  }

  async function append(path: string, data: string) {
    // Prefer appendFile if available; fallback to read+write
    if ((Filesystem as any).appendFile) {
      await (Filesystem as any).appendFile({ path, directory: dir, data });
    } else {
      const existing = await Filesystem.readFile({ path, directory: dir })
        .then((r) => r.data)
        .catch(() => "");
      await Filesystem.writeFile({
        path,
        directory: dir,
        data: existing + data,
      });
    }
  }

  function filePath(): string {
    const stamp = rotate ? `-${today()}` : "";
    return `${basePath}${baseName}${stamp}${ext}`;
  }

  return {
    async log(entry: LogRecord) {
      const line = toLine(entry) + "";
      const path = filePath();
      try {
        await ensureFile(path);
        await append(path, line);
      } catch {
        /* ignore FS errors (e.g., no permission) */
      }
    },
  };
}
