import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import type { AdminDiningTableDto } from '@dineflow/shared';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Pencil,
  Power,
  RefreshCw,
  X,
} from 'lucide-react';

import { getPublicAppOrigin } from '@web/lib/public-url.ts';

interface TableQrStandeeCardProps {
  table: AdminDiningTableDto;
  restaurantSlug: string;
  publicOrigin?: string;
  onCopyLink: (url: string, tableNumber: string) => void;
  onRotateToken: (tableId: string) => void;
  onUpdateTable: (
    tableId: string,
    payload: { label?: string | null; capacity?: number; isActive?: boolean }
  ) => void;
  isBusy: boolean;
}

export function TableQrStandeeCard({
  table,
  restaurantSlug,
  publicOrigin,
  onCopyLink,
  onRotateToken,
  onUpdateTable,
  isBusy,
}: TableQrStandeeCardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(table.label ?? '');
  const [capacity, setCapacity] = useState(String(table.capacity));

  const relativePath = `/r/${restaurantSlug}/t/${table.qrToken}`;
  const resolvedOrigin = getPublicAppOrigin(publicOrigin);
  const fullUrl = resolvedOrigin ? `${resolvedOrigin}${relativePath}` : relativePath;

  useEffect(() => {
    setLabel(table.label ?? '');
    setCapacity(String(table.capacity));
  }, [table.label, table.capacity]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    void QRCode.toCanvas(canvas, fullUrl, {
      width: 152,
      margin: 2,
      color: {
        dark: '#140D08',
        light: '#FAF4EA',
      },
    });
  }, [fullUrl]);

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${restaurantSlug}-table-${table.tableNumber}-qr.png`;
    link.click();
  };

  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl border border-white/10 bg-[#140F0B] p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="font-serif text-xl font-semibold text-[#FAF4EA]">
              Table {table.tableNumber}
            </h3>
            <span
              className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                table.isActive
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-red-500/15 text-red-300'
              }`}
            >
              {table.isActive ? 'Active' : 'Inactive'}
            </span>
          </div>
          <p className="mt-1 truncate text-xs text-[#B8A898]">
            {table.label ? table.label : 'Standard Dining Table'}
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-[#8D7D6D]">
            Seats up to {table.capacity} guests
          </p>
        </div>

        <div className="shrink-0 overflow-hidden rounded-lg border border-white/15 bg-[#FAF4EA] p-1">
          <canvas
            ref={canvasRef}
            aria-label={`QR code for Table ${table.tableNumber}`}
            className="block h-[88px] w-[88px]"
          />
        </div>
      </div>

      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onUpdateTable(table.id, {
              label: label.trim() || null,
              capacity: Math.max(1, Math.min(30, Number(capacity) || 4)),
            });
            setEditing(false);
          }}
          className="space-y-2.5 border-t border-white/10 pt-3"
        >
          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Area / Label"
              maxLength={80}
              className="col-span-2 min-h-[38px] rounded-lg border border-white/12 bg-[#0F0B08] px-2.5 py-1.5 text-xs text-[#FAF4EA] focus:border-[#F28C28] focus:outline-none"
            />
            <input
              type="number"
              min={1}
              max={30}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              aria-label="Guest capacity"
              className="min-h-[38px] rounded-lg border border-white/12 bg-[#0F0B08] px-2.5 py-1.5 text-xs tabular-nums text-[#FAF4EA] focus:border-[#F28C28] focus:outline-none"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/12 px-2.5 py-1 text-xs text-[#B8A898] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
            <button
              type="submit"
              disabled={isBusy}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#F28C28] px-3 py-1 text-xs font-semibold text-[#140D08] hover:bg-[#F59E0B]"
            >
              <Check className="h-3.5 w-3.5" />
              Save
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
          <Link
            to={relativePath}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-[#F28C28] px-3 py-1.5 text-xs font-semibold text-[#140D08] hover:bg-[#F59E0B] whitespace-nowrap"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open QR
          </Link>
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-white/12 px-3 py-1.5 text-xs text-[#E7DCCD] hover:border-[#F28C28] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            PNG
          </button>
          <button
            type="button"
            onClick={() => onCopyLink(fullUrl, table.tableNumber)}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-white/12 px-3 py-1.5 text-xs text-[#E7DCCD] hover:border-[#F28C28] whitespace-nowrap"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy
          </button>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-white/12 px-3 py-1.5 text-xs text-[#E7DCCD] hover:border-[#F28C28] whitespace-nowrap"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onUpdateTable(table.id, { isActive: !table.isActive })}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-white/12 px-3 py-1.5 text-xs text-[#B8A898] hover:border-[#F28C28] hover:text-[#FAF4EA] whitespace-nowrap"
          >
            <Power className="h-3.5 w-3.5" />
            {table.isActive ? 'Disable' : 'Enable'}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onRotateToken(table.id)}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-white/12 px-3 py-1.5 text-xs text-[#B8A898] hover:border-[#F28C28] hover:text-[#FAF4EA] whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Rotate
          </button>
        </div>
      )}
    </div>
  );
}
