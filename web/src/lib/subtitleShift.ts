function parseVttSeconds(ts: string): number {
  const parts = ts.trim().split(':');
  if (parts.length === 3) {
    return Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2].replace(',', '.'));
  }
  if (parts.length === 2) {
    return Number(parts[0]) * 60 + Number(parts[1].replace(',', '.'));
  }
  return 0;
}

function formatVttSeconds(sec: number): string {
  const clamped = Math.max(0, sec);
  const totalMs = Math.round(clamped * 1000);
  const h = Math.floor(totalMs / 3600000);
  const m = Math.floor((totalMs % 3600000) / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function shiftVttTimestamps(vtt: string, offsetSeconds: number): string {
  if (!offsetSeconds || offsetSeconds <= 0) return vtt;
  const blocks = vtt.replace(/\r\n/g, '\n').split(/\n{2,}/);
  const out: string[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (i === 0 && block.trimStart().startsWith('WEBVTT')) {
      out.push(block);
      continue;
    }
    const lines = block.split('\n');
    const timingIdx = lines.findIndex((l) => l.includes('-->'));
    if (timingIdx === -1) {
      out.push(block);
      continue;
    }
    const match = /^((?:\d+:)?\d{2}:\d{2}[.,]\d{3})\s*-->\s*((?:\d+:)?\d{2}:\d{2}[.,]\d{3})(.*)$/.exec(
      lines[timingIdx].trim()
    );
    if (!match) {
      out.push(block);
      continue;
    }
    const start = parseVttSeconds(match[1]) - offsetSeconds;
    const end = parseVttSeconds(match[2]) - offsetSeconds;
    if (end <= 0) continue;

    lines[timingIdx] = `${formatVttSeconds(Math.max(0, start))} --> ${formatVttSeconds(end)}${match[3]}`;
    out.push(lines.join('\n'));
  }

  return out.join('\n\n') + '\n';
}

function parseAssSeconds(ts: string): number {
  const parts = ts.trim().split(':');
  if (parts.length !== 3) return 0;
  return Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2]);
}

function formatAssSeconds(sec: number): string {
  const clamped = Math.max(0, sec);
  const totalCs = Math.round(clamped * 100);
  const h = Math.floor(totalCs / 360000);
  const m = Math.floor((totalCs % 360000) / 6000);
  const s = Math.floor((totalCs % 6000) / 100);
  const cs = totalCs % 100;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function shiftAssTimestamps(ass: string, offsetSeconds: number): string {
  if (!offsetSeconds || offsetSeconds <= 0) return ass;
  const lines = ass.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];

  for (const line of lines) {
    if (!line.startsWith('Dialogue:')) {
      out.push(line);
      continue;
    }
    const rest = line.slice('Dialogue:'.length);
    const fields = rest.split(',');
    if (fields.length < 10) {
      out.push(line);
      continue;
    }
    const start = parseAssSeconds(fields[1]) - offsetSeconds;
    const end = parseAssSeconds(fields[2]) - offsetSeconds;
    if (end <= 0) continue;

    fields[1] = formatAssSeconds(Math.max(0, start));
    fields[2] = formatAssSeconds(end);
    out.push(`Dialogue:${fields.join(',')}`);
  }

  return out.join('\n');
}
