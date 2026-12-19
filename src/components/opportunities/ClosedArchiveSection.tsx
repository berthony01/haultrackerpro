import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Archive, ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  CLOSED_ARCHIVE_PAGE_SIZE,
  paginateList,
  statusBreakdown,
} from '@/lib/opportunities/closedList';

interface ClosedArchiveSectionProps<T extends { id: string; status?: string | null }> {
  title?: string;
  description?: string;
  items: readonly T[];
  statusLabels: Record<string, string>;
  renderItem: (item: T) => ReactNode;
  /** Open automatically when the user explicitly filters to a closed status. */
  forceOpen?: boolean;
  /** Changing this resets pagination, for example when search/filter changes. */
  resetKey?: string;
  testId?: string;
}

/**
 * Closed work stays available without making the working page endless.
 * Collapsed by default, with counts first and 10 records per page when opened.
 */
export function ClosedArchiveSection<T extends { id: string; status?: string | null }>({
  title = 'Closed archive',
  description = 'Closed records are kept here so active work stays first.',
  items,
  statusLabels,
  renderItem,
  forceOpen = false,
  resetKey = '',
  testId = 'closed-archive',
}: ClosedArchiveSectionProps<T>) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const isOpen = forceOpen || open;

  useEffect(() => {
    setPage(1);
  }, [resetKey]);

  const breakdown = useMemo(
    () => statusBreakdown(items, statusLabels),
    [items, statusLabels],
  );
  const result = paginateList(items, page, CLOSED_ARCHIVE_PAGE_SIZE);

  if (items.length === 0) return null;

  const controls = result.pageCount > 1 ? (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-muted-foreground" aria-live="polite">
        Showing {result.start}–{result.end} of {result.total} closed · Page {result.page} of{' '}
        {result.pageCount}
      </p>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11"
          disabled={result.page <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          aria-label="Previous closed page"
        >
          <ChevronLeft className="h-4 w-4" /> Previous
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11"
          disabled={result.page >= result.pageCount}
          onClick={() => setPage((p) => Math.min(result.pageCount, p + 1))}
          aria-label="Next closed page"
        >
          Next <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  ) : (
    <p className="text-xs text-muted-foreground" aria-live="polite">
      Showing {result.start}–{result.end} of {result.total} closed
    </p>
  );

  return (
    <section className="space-y-3" data-testid={testId} aria-label={title}>
      <Card className="border-border/60 bg-muted/20 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="rounded-xl bg-muted p-2 text-muted-foreground">
              <Archive className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-foreground">
                  {title}
                </h2>
                <Badge variant="outline" className="bg-background/60">
                  {items.length}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{description}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {breakdown.map((entry) => (
                  <Badge key={entry.status} variant="outline" className="bg-background/50">
                    {entry.label}: {entry.count}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 shrink-0"
            aria-expanded={isOpen}
            onClick={() => setOpen((value) => !value)}
          >
            {isOpen ? (
              <>
                Hide closed <ChevronUp className="h-4 w-4" />
              </>
            ) : (
              <>
                Show closed <ChevronDown className="h-4 w-4" />
              </>
            )}
          </Button>
        </div>
      </Card>

      {isOpen && (
        <div className="space-y-3">
          {controls}
          <div className="space-y-3">{result.pageItems.map((item) => renderItem(item))}</div>
          {result.pageCount > 1 && controls}
        </div>
      )}
    </section>
  );
}

interface ShowMoreListProps<T extends { id: string }> {
  items: readonly T[];
  renderItem: (item: T) => ReactNode;
  pageSize?: number;
  resetKey?: string;
  label?: string;
}

/** Keeps long active lists from rendering hundreds of cards at once. */
export function ShowMoreList<T extends { id: string }>({
  items,
  renderItem,
  pageSize = CLOSED_ARCHIVE_PAGE_SIZE,
  resetKey = '',
  label = 'records',
}: ShowMoreListProps<T>) {
  const [visible, setVisible] = useState(pageSize);
  useEffect(() => setVisible(pageSize), [pageSize, resetKey]);
  const shown = items.slice(0, visible);
  return (
    <div className="space-y-3">
      {shown.map((item) => renderItem(item))}
      {items.length > pageSize && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            Showing {shown.length} of {items.length} {label}
          </p>
          {visible < items.length ? (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setVisible((value) => value + pageSize)}
            >
              Show more ({items.length - visible} remaining)
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setVisible(pageSize)}
            >
              Show less
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
