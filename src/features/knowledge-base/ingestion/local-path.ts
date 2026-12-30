import { IngestError } from "./errors";

// UNC and device paths start with two separators: \\\\server, \\\\?\\ and \\\\.\\
const REMOTE_OR_DEVICE = /^[\\/]{2}/;
// Windows device names work in any folder and with any extension.
const DEVICE_NAME = /^(con|prn|aux|nul|conin\$|conout\$|(com|lpt)[1-9¹²³])(\.| |$)/i;

// Checked on the text of the path, before anything resolves or opens it. A network drive mapped
// to a letter looks local and is not detected.
export function assertLocalPath(value: string): void {
  if (
    REMOTE_OR_DEVICE.test(value) ||
    value.includes("\0") ||
    value.split(/[\\/]/).some((segment) => DEVICE_NAME.test(segment))
  ) {
    throw new IngestError("path_not_allowed");
  }
}
