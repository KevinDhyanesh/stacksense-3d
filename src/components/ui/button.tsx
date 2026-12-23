import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold transition-[color,background-color,border-color,box-shadow,scale] duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]",
  {
    variants: {
      variant: {
        default: 'lit lit-strong bg-primary text-primary-foreground',
        destructive: 'bg-destructive text-white hover:bg-destructive/90',
        outline: 'lit border border-input bg-transparent hover:border-ring hover:text-accent-foreground',
        secondary: 'lit lit-strong bg-secondary text-secondary-foreground',
        ghost: 'hover:bg-accent hover:text-accent-foreground',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4 py-2 has-[>svg]:px-3',
        sm: 'h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-2.5',
        lg: 'h-10 rounded-md px-6 has-[>svg]:px-4',
        xl: 'min-h-13 rounded-md px-8 text-base whitespace-normal',
        icon: 'size-9',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

/** Letters that roll over on hover. Screen readers get the plain words. */
function RollingText({ text }: { text: string }) {
  let n = 0
  return (
    <span>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {text.split(/(\s+)/).map((word, w) => (/^\s*$/.test(word) ? word && ' ' : (
          <span key={w} className="inline-block whitespace-nowrap">
            {[...word].map((letter, i) => <span key={i} className="letter" data-letter={letter} style={{ '--n': n++ } as React.CSSProperties}><span>{letter}</span></span>)}
          </span>
        )))}
      </span>
    </span>
  )
}

/** Turns the words inside a button into rolling letters and leaves icons alone. */
function rollWords(children: React.ReactNode) {
  const parts: React.ReactNode[] = []
  let text = ''
  const flush = () => {
    if (text.trim()) parts.push(<RollingText key={parts.length} text={text.trim()} />)
    text = ''
  }
  for (const child of React.Children.toArray(children)) {
    if (typeof child === 'string' || typeof child === 'number') text += child
    else { flush(); parts.push(child) }
  }
  flush()
  return parts
}

/** Tells the button where the cursor is, so the blueprint grid lights up under it. */
function followCursor(e: React.PointerEvent<HTMLElement>) {
  const box = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--x', `${e.clientX - box.left}px`)
  e.currentTarget.style.setProperty('--y', `${e.clientY - box.top}px`)
}

function Button({
  className,
  variant,
  size,
  asChild = false,
  children,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'button'
  const rolls = !asChild && (!variant || variant === 'default' || variant === 'secondary')
  return <Comp data-slot="button" className={cn(buttonVariants({ variant, size, className }))} onPointerMove={followCursor} {...props}>{rolls ? rollWords(children) : children}</Comp>
}

// eslint-disable-next-line react-refresh/only-export-components
export { Button, buttonVariants }
