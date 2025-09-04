import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

export interface ExportLogsOptions {
  directory?: keyof typeof Directory | Directory; // default: 'Data'
  basePath?: string; // default: 'logs/'
  zipName?: string; // default: 'logs-export'
}

function tsStamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(
    d.getHours()
  )}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export async function exportLogsZip(
  opts: ExportLogsOptions = {}
): Promise<void> {
  const dir = (opts.directory ?? "Data") as Directory;
  const basePath = opts.basePath ?? "logs/";
  const zipName = opts.zipName ?? "logs-export";
  const folder = basePath.endsWith("/") ? basePath.slice(0, -1) : basePath;

  try {
    const rd = await Filesystem.readdir({ directory: dir, path: folder });
    const names: string[] = Array.isArray((rd as any).files)
      ? (rd as any).files.map((f: any) => f.name ?? f)
      : ((rd as any).files ?? (rd as any)).map((f: any) => f.name ?? f);
    const logNames = names.filter((n) => n.endsWith(".log"));

    // Próbáljuk meg ZIP-elni JSZip-pel
    try {
      // @ts-ignore - dinamikus betöltés
      const mod = await import("jszip");
      const JSZip = (mod.default ?? mod) as any;
      const zip = new JSZip();
      for (const name of logNames) {
        const path = `${folder}/${name}`;
        const data = await Filesystem.readFile({ directory: dir, path });
        // Capacitor v6: data (base64 vagy string). Feltételezzük string-et; kódoljuk base64-re, ha kell.
        const base64 = /^([A-Za-z0-9+/=]+)$/.test(data.data as string)
          ? data.data
          : btoa(unescape(encodeURIComponent(data.data as string)));
        zip.file(name, base64, { base64: true });
      }
      const outB64 = await zip.generateAsync({ type: "base64" });
      const zipPath = `${basePath}${zipName}-${tsStamp()}.zip`;
      await Filesystem.writeFile({
        directory: dir,
        path: zipPath,
        data: outB64,
        recursive: true,
      });
      const uri = await Filesystem.getUri({ directory: dir, path: zipPath });
      await Share.share({
        title: "Logs export",
        text: "Application logs",
        url: uri.uri,
      });
      return;
    } catch {
      // Fallback: egyszerű TXT export
      let all = "";
      for (const name of logNames) {
        const path = `${folder}/${name}`;
        const data = await Filesystem.readFile({ directory: dir, path });
        all += `===== ${name} =====` + (data.data as string) + "";
      }
      const txtPath = `${basePath}${zipName}-${tsStamp()}.txt`;
      await Filesystem.writeFile({
        directory: dir,
        path: txtPath,
        data: all,
        recursive: true,
      });
      const uri = await Filesystem.getUri({ directory: dir, path: txtPath });
      await Share.share({
        title: "Logs export",
        text: "Application logs",
        url: uri.uri,
      });
      return;
    }
  } catch (e) {
    // nincs mappa vagy fájl – csendes ignore
  }
}
