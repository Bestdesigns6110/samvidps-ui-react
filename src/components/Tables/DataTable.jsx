import React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { EmptyState } from '../Common/EmptyState';
import './Tables.css';

export function DataTable({
  columns,
  data,
  rowKey = 'id',
  sortConfig = null,
  onSort = null,
  rowClassName = null,
  emptyTitle = 'No matching records',
  emptyDescription = 'Try adjusting your search or filter settings.',
  emptyAction = null,
  emptyIcon,
}) {
  if (!data || data.length === 0) {
    return (
      <EmptyState
        icon={emptyIcon}
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }

  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((col) => {
              const isSortable = Boolean(col.sortable && onSort);
              const isActive = sortConfig?.key === col.key;
              return (
                <th
                  key={col.key}
                  className={`${isSortable ? 'sortable' : ''} ${col.align === 'right' ? 'text-right' : ''}`}
                  style={col.width ? { width: col.width } : undefined}
                  onClick={isSortable ? () => onSort(col.key) : undefined}
                >
                  <span className="th-inner">
                    {col.label}
                    {isSortable &&
                      (isActive ? (
                        sortConfig.direction === 'asc' ? (
                          <ArrowUp size={13} />
                        ) : (
                          <ArrowDown size={13} />
                        )
                      ) : (
                        <ArrowUpDown size={12} style={{ opacity: 0.45 }} />
                      ))}
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr
              key={typeof rowKey === 'function' ? rowKey(row) : row[rowKey]}
              className={rowClassName ? rowClassName(row) : undefined}
            >
              {columns.map((col) => (
                <td key={col.key} className={col.align === 'right' ? 'text-right' : undefined}>
                  {col.render ? col.render(row) : row[col.key] ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
