import { Button } from "@/components/ui/button";

interface PaginationProps {
  skip: number;
  take: number;
  total?: number;
  onSkipChange: (skip: number) => void;
}

export function Pagination({ skip, take, total, onSkipChange }: PaginationProps) {
  const hasPrev = skip > 0;
  const hasNext = total !== undefined ? skip + take < total : true;
  const from = total === 0 ? 0 : skip + 1;
  const to = total !== undefined ? Math.min(skip + take, total) : skip + take;

  return (
    <div className="flex items-center justify-between pt-4 pb-2">
      {total !== undefined ? (
        <p className="text-xs text-fg-dim">
          Exibindo {from}&ndash;{to} de {total}
        </p>
      ) : (
        <div />
      )}
      <div className="flex gap-2">
        <Button
          variant="ghost"
          size="sm"
          disabled={!hasPrev}
          onClick={() => onSkipChange(Math.max(0, skip - take))}
        >
          ← Anterior
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={!hasNext}
          onClick={() => onSkipChange(skip + take)}
        >
          Próximo →
        </Button>
      </div>
    </div>
  );
}
