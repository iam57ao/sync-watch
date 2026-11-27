import type { PlaylistItem } from '../types';

export interface PlaylistFolderNode {
  name: string;
  path: string;
  itemIds: number[];
  subfolderCount: number;
  activeItem: PlaylistItem | null;
  addedByName: string;
}

export function normalizeFolderPath(raw?: string): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/\\/g, '/')
    .replace(/\/+/g, '/')
    .replace(/^\/+|\/+$/g, '');
}

export function parentFolderPath(folderPath: string): string {
  const norm = normalizeFolderPath(folderPath);
  if (!norm) return '';
  const idx = norm.lastIndexOf('/');
  return idx <= 0 ? '' : norm.slice(0, idx);
}

/**
 * Projects a flat playlist into folders and direct items at `currentFolderPath`,
 * preserving playlist item order and bubbling currently playing items to ancestor folders.
 */
export function buildPlaylistFolderView(
  playlist: PlaylistItem[],
  currentFolderPath: string,
  currentItemId: number | null
): { folders: PlaylistFolderNode[]; items: PlaylistItem[] } {
  const current = normalizeFolderPath(currentFolderPath);
  const folderMap = new Map<string, PlaylistFolderNode>();
  const directSubfolders = new Map<string, Set<string>>();
  const items: PlaylistItem[] = [];

  for (const item of playlist) {
    const itemFolder = normalizeFolderPath(item.meta?.folderPath);
    if (itemFolder === current) {
      items.push(item);
      continue;
    }

    let remainder = '';
    if (!current) {
      if (!itemFolder) continue;
      remainder = itemFolder;
    } else if (itemFolder.startsWith(`${current}/`)) {
      remainder = itemFolder.slice(current.length + 1);
    } else {
      continue;
    }

    const parts = remainder.split('/').filter(Boolean);
    if (parts.length === 0) continue;

    const childName = parts[0];
    const childPath = current ? `${current}/${childName}` : childName;

    let node = folderMap.get(childPath);
    if (!node) {
      node = {
        name: childName,
        path: childPath,
        itemIds: [],
        subfolderCount: 0,
        activeItem: null,
        addedByName: item.addedByName,
      };
      folderMap.set(childPath, node);
      directSubfolders.set(childPath, new Set());
    }

    node.itemIds.push(item.id);
    if (parts.length > 1) {
      directSubfolders.get(childPath)!.add(parts[1]);
    }
    if (item.id === currentItemId) {
      node.activeItem = item;
    }
  }

  for (const [childPath, node] of folderMap) {
    node.subfolderCount = directSubfolders.get(childPath)?.size ?? 0;
  }

  return {
    folders: Array.from(folderMap.values()),
    items,
  };
}
