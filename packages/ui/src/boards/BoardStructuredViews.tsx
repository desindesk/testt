import React from 'react';
import { BoardCanvasItem, exportBoardCutSheetCsv } from '@cwos/domain';
import { Button as AntButton, Tag } from 'antd';
import { DownloadOutlined, EyeOutlined, PrinterOutlined } from '@ant-design/icons';

function itemTitle(item: BoardCanvasItem): string {
  const p = item.payload ?? {};
  return String(
    p.name || p.title || p.label || p.fileName || p.caption || p.text || item.kind.replace(/_/g, ' ')
  );
}

export interface BoardListViewProps {
  items: BoardCanvasItem[];
  selectedIds: string[];
  onSelectAndFocus: (item: BoardCanvasItem) => void;
  onSwitchToCanvas: () => void;
}

export const BoardListView: React.FC<BoardListViewProps> = ({
  items,
  selectedIds,
  onSelectAndFocus,
  onSwitchToCanvas
}) => {
  return (
    <div
      data-testid="board-list-view"
      style={{ flex: 1, overflowY: 'auto', padding: '20px 24px', background: 'var(--cw-bg-surface)' }}
    >
      <div style={{ maxWidth: 960, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Board Items ({items.length})</h2>
            <div style={{ fontSize: 12.5, color: 'var(--cw-text-secondary)' }}>
              Structured view of every element on this Board. Selecting an item opens its Inspector.
            </div>
          </div>
          <AntButton size="small" onClick={onSwitchToCanvas}>Back to Canvas</AntButton>
        </div>

        {items.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--cw-text-muted)', border: '1px dashed var(--cw-border-subtle)', borderRadius: 8 }}>
            No items on this Board yet. Switch to Canvas or use the toolbar to add elements.
          </div>
        ) : (
          <div className="cw-list-table" style={{ border: '1px solid var(--cw-border-subtle)', borderRadius: 8, overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: 'var(--cw-bg-subtle)', textAlign: 'left' }}>
                  <th style={{ padding: '8px 12px', fontWeight: 600 }}>Name</th>
                  <th style={{ padding: '8px 12px', fontWeight: 600 }}>Type</th>
                  <th style={{ padding: '8px 12px', fontWeight: 600 }}>Position</th>
                  <th style={{ padding: '8px 12px', fontWeight: 600 }}>Status</th>
                  <th style={{ padding: '8px 12px', fontWeight: 600, textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const isSel = selectedIds.includes(item.id);
                  return (
                    <tr
                      key={item.id}
                      onClick={() => onSelectAndFocus(item)}
                      style={{
                        borderTop: '1px solid var(--cw-border-subtle)',
                        background: isSel ? 'var(--cw-selection-bg)' : undefined,
                        cursor: 'pointer'
                      }}
                    >
                      <td style={{ padding: '8px 12px', fontWeight: 500 }}>{itemTitle(item)}</td>
                      <td style={{ padding: '8px 12px', textTransform: 'capitalize', color: 'var(--cw-text-secondary)' }}>
                        {item.kind.replace(/_/g, ' ')}
                      </td>
                      <td style={{ padding: '8px 12px', color: 'var(--cw-text-muted)', fontSize: 12 }}>
                        {Math.round(item.x)}, {Math.round(item.y)}
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        {item.sourceStatus === 'unavailable' ? (
                          <Tag color="warning">Unavailable</Tag>
                        ) : item.locked ? (
                          <Tag>Locked</Tag>
                        ) : (
                          <Tag color="success">Active</Tag>
                        )}
                      </td>
                      <td style={{ padding: '8px 12px', textAlign: 'right' }}>
                        <AntButton
                          size="small"
                          type="text"
                          icon={<EyeOutlined />}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectAndFocus(item);
                            onSwitchToCanvas();
                          }}
                        >
                          Focus
                        </AntButton>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export interface BoardCutSheetViewProps {
  boardName: string;
  items: BoardCanvasItem[];
  onSelectItem: (item: BoardCanvasItem) => void;
}

export const BoardCutSheetView: React.FC<BoardCutSheetViewProps> = ({
  boardName,
  items,
  onSelectItem
}) => {
  const specItems = items.filter(
    (i) => i.kind === 'material_card' || i.kind === 'furniture_card' || i.kind === 'swatch' || i.kind === 'image'
  );

  const handleDownloadCsv = () => {
    const csv = exportBoardCutSheetCsv(boardName, specItems);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${boardName.replace(/[^a-z0-9-_]+/gi, '_')}_cut_sheet.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      data-testid="board-cutsheet-view"
      style={{ flex: 1, overflowY: 'auto', padding: '20px 24px', background: 'var(--cw-bg-surface)' }}
    >
      <div style={{ maxWidth: 1080, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Cut Sheet &amp; Product Schedule — {boardName}</h2>
            <div style={{ fontSize: 12.5, color: 'var(--cw-text-secondary)' }}>
              Auto-derived from Material cards, Furniture cards, Colour Swatches, and Reference Images on this Board. Missing fields are explicitly marked.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <AntButton size="small" icon={<DownloadOutlined />} data-testid="cutsheet-export-csv" onClick={handleDownloadCsv}>
              Export CSV (Excel)
            </AntButton>
            <AntButton size="small" icon={<PrinterOutlined />} onClick={() => window.print()}>
              Print / Save PDF
            </AntButton>
          </div>
        </div>

        {specItems.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--cw-text-muted)', border: '1px dashed var(--cw-border-subtle)', borderRadius: 8 }}>
            No Material, Furniture, Swatch, or Image cards on this Board yet. Add them in Canvas view to populate the Cut Sheet.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
            {specItems.map((item) => {
              const p = item.payload ?? {};
              const isSwatch = item.kind === 'swatch';
              const name = String(p.name || p.caption || item.kind.replace(/_/g, ' '));
              const supplier = String(p.manufacturer || p.brand || '');
              const refCode = String(p.productRef || p.dimensions || (isSwatch ? p.hex : '') || '');
              const sourceUrl = String(p.sourceUrl || '');
              const notes = String(p.notes || p.description || '');
              return (
                <div
                  key={item.id}
                  onClick={() => onSelectItem(item)}
                  style={{
                    border: '1px solid var(--cw-border-subtle)',
                    borderRadius: 10,
                    overflow: 'hidden',
                    background: 'var(--cw-bg-surface)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column'
                  }}
                >
                  {isSwatch ? (
                    <div style={{ height: 84, background: String(p.hex || '#5046C8') }} />
                  ) : p.src ? (
                    <img src={String(p.src)} alt={name} style={{ width: '100%', height: 140, objectFit: 'cover', display: 'block' }} />
                  ) : (
                    <div style={{ height: 84, background: 'var(--cw-bg-subtle)', display: 'grid', placeItems: 'center', fontSize: 12, color: 'var(--cw-text-muted)' }}>
                      No image attached
                    </div>
                  )}
                  <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5 }}>
                    <span style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', color: 'var(--cw-text-muted)' }}>
                      {item.kind.replace(/_/g, ' ')}
                    </span>
                    <strong style={{ fontSize: 14 }}>{name}</strong>
                    <div>
                      <span style={{ color: 'var(--cw-text-muted)' }}>Supplier / Brand: </span>
                      <span>{supplier || <em>Missing</em>}</span>
                    </div>
                    <div>
                      <span style={{ color: 'var(--cw-text-muted)' }}>Ref / Spec: </span>
                      <span>{refCode || <em>Missing</em>}</span>
                    </div>
                    <div>
                      <span style={{ color: 'var(--cw-text-muted)' }}>Source: </span>
                      {sourceUrl ? (
                        <a href={sourceUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                          Open product page
                        </a>
                      ) : (
                        <em>Not recorded</em>
                      )}
                    </div>
                    {notes ? <div style={{ marginTop: 4, color: 'var(--cw-text-secondary)' }}>{notes}</div> : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
