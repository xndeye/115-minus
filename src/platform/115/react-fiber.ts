interface ReactHook {
  memoizedState: unknown;
  next: ReactHook | null;
}

export interface ReactFiber {
  key?: string;
  memoizedState?: ReactHook | null;
  memoizedProps?: {
    file?: unknown;
    share_code?: unknown;
    receive_code?: unknown;
    data?: unknown;
    target_files?: unknown;
  };
  return: ReactFiber | null;
  alternate?: ReactFiber | null;
}

const isFiber = (value: unknown): value is ReactFiber =>
  typeof value === 'object' && value !== null && 'return' in value;

export const findFiber = (element: Element): ReactFiber | undefined => {
  const key = Object.keys(element).find((item) => item.startsWith('__reactFiber$'));
  if (!key) return;
  const value: unknown = Reflect.get(element, key);
  if (!isFiber(value)) return;
  const props: unknown = Reflect.get(element, key.replace('__reactFiber$', '__reactProps$'));
  const { alternate } = value;
  return props && alternate && alternate.memoizedProps === props ? alternate : value;
};
