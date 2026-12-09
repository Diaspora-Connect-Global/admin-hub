import { useCallback, useEffect, useRef, useState } from "react";
import { vi } from "vitest";

type Vars = Record<string, unknown>;
type Data = Record<string, unknown>;
type Doc = { definitions: ReadonlyArray<{ name?: { value: string } }> };

const opName = (doc: Doc) => doc.definitions[0]?.name?.value ?? "";

/** Per-operation response factories, set by each test. */
export const fake = {
  queries: {} as Record<string, (vars: Vars) => unknown>,
  mutate: vi.fn() as ReturnType<typeof vi.fn>,
  reset() {
    this.queries = {};
    this.mutate = vi.fn();
  },
};

interface Options {
  variables?: Vars;
  skip?: boolean;
}

function useQuery(doc: Doc, options: Options = {}) {
  const name = opName(doc);
  const [data, setData] = useState<Record<string, unknown> | undefined>(undefined);
  const [loading, setLoading] = useState(!options.skip);
  const varsKey = JSON.stringify(options.variables ?? {});
  const varsRef = useRef(options.variables ?? {});
  varsRef.current = options.variables ?? {};

  useEffect(() => {
    if (options.skip) return;
    setData(undefined);
    setLoading(true);
    setData(fake.queries[name]?.(varsRef.current) as Record<string, unknown>);
    setLoading(false);
  }, [name, varsKey, options.skip]);

  const refetch = useCallback(async () => {
    const fresh = fake.queries[name]?.(varsRef.current) as Record<string, unknown>;
    setData(fresh);
    return { data: fresh };
  }, [name]);

  const fetchMore = useCallback(
    async ({ variables, updateQuery }: { variables: Vars; updateQuery: (prev: Data | undefined, o: { fetchMoreResult: unknown }) => Data }) => {
      const more = fake.queries[name]?.(variables);
      setData((prev) => updateQuery(prev, { fetchMoreResult: more }));
    },
    [name],
  );

  return { data, loading, error: undefined as unknown, refetch, fetchMore };
}

export const fakeApolloModule = {
  useQuery,
  useApolloClient: () => ({ mutate: (args: unknown) => fake.mutate(args) }),
  useMutation: () => [vi.fn(), { loading: false }],
};

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-/i;

/** Fails the test if any rendered text looks like an internal (uuid) id. */
export function expectNoIds(container: HTMLElement = document.body) {
  const text = container.textContent ?? "";
  if (UUID.test(text)) throw new Error(`A uuid-looking string is rendered: ${text.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]*/i)?.[0]}`);
}
