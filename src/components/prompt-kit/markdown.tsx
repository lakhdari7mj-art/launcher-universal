import { Check, Copy } from "lucide-react";
import { marked } from "marked";
import { memo, useId, useMemo, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";

import { cn } from "@/lib/utils";
import { CodeBlock, CodeBlockCode, CodeBlockGroup } from "./code-block";

export type MarkdownProps = {
  children: string;
  id?: string;
  className?: string;
  components?: Partial<Components>;
};

function parseMarkdownIntoBlocks(markdown: string): string[] {
  const tokens = marked.lexer(markdown);
  return tokens.map((token) => token.raw);
}

function extractLanguage(className?: string): string {
  if (!className) return "plaintext";
  const match = className.match(/language-([\w-]+)/);
  return match ? match[1] : "plaintext";
}

function CopyableCodeBlock({ code, language, className }: { code: string; language: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard.writeText(code).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      },
      () => {},
    );
  };
  return (
    <CodeBlock className={cn("my-2 border-white/10 bg-[#0b0e15]", className)}>
      <CodeBlockGroup className="border-b border-white/8 bg-white/[0.03] px-3.5 py-1.5 text-xs text-muted-foreground">
        <span className="font-mono uppercase tracking-wider text-[11px]">{language}</span>
        <button
          type="button"
          onClick={copy}
          aria-label="Copier le code"
          className="press inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground outline-none hover:bg-white/8 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          {copied ? <Check className="size-3.5 text-[#5ce0b8]" /> : <Copy className="size-3.5" />}
          <span>{copied ? "Copié" : "Copier"}</span>
        </button>
      </CodeBlockGroup>
      <CodeBlockCode code={code} language={language} className="[&>pre]:!bg-transparent [&>pre]:px-4 [&>pre]:py-3.5" />
    </CodeBlock>
  );
}

/**
 * Composants Markdown de prompt-kit adaptés à la sécurité d'Everdock :
 * aucun lien cliquable ni image distante (protège contre l'exfiltration depuis un mail piégé).
 */
const INITIAL_COMPONENTS: Partial<Components> = {
  a: ({ children }) => <span className="text-(--accent-strong)">{children}</span>,
  img: () => null,
  code: function CodeComponent({ className, children, ...props }) {
    const isInline =
      !props.node?.position?.start.line ||
      props.node?.position?.start.line === props.node?.position?.end.line;

    if (isInline) {
      return (
        <code
          className={cn(
            "rounded-md bg-[rgb(var(--accent-rgb)/0.14)] px-1.5 py-0.5 font-mono text-[0.88em] text-(--accent-strong)",
            className,
          )}
          {...props}
        >
          {children}
        </code>
      );
    }

    const language = extractLanguage(className);
    const code = String(children ?? "").replace(/\n$/, "");

    return <CopyableCodeBlock code={code} language={language} className={className} />;
  },
  pre: function PreComponent({ children }) {
    return <>{children}</>;
  },
};

const MemoizedMarkdownBlock = memo(
  function MarkdownBlock({
    content,
    components = INITIAL_COMPONENTS,
  }: {
    content: string;
    components?: Partial<Components>;
  }) {
    return (
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]} components={components}>
        {content}
      </ReactMarkdown>
    );
  },
  (prevProps, nextProps) => prevProps.content === nextProps.content,
);

MemoizedMarkdownBlock.displayName = "MemoizedMarkdownBlock";

function MarkdownComponent({
  children,
  id,
  className,
  components = INITIAL_COMPONENTS,
}: MarkdownProps) {
  const generatedId = useId();
  const blockId = id ?? generatedId;
  const blocks = useMemo(() => parseMarkdownIntoBlocks(children), [children]);

  return (
    <div className={className}>
      {blocks.map((block, index) => (
        <MemoizedMarkdownBlock key={`${blockId}-block-${index}`} content={block} components={components} />
      ))}
    </div>
  );
}

const Markdown = memo(MarkdownComponent);
Markdown.displayName = "Markdown";

export { Markdown };
