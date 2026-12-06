import { useEffect, type RefObject } from 'react';
import { mountPortfolioMotion } from './controller';

export function usePortfolioMotion(scope: RefObject<HTMLDivElement | null>, content: unknown, filter: string) {
  useEffect(() => {
    if (scope.current) return mountPortfolioMotion(scope.current);
  }, [scope, content, filter]);
}
