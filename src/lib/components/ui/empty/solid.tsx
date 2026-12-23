import type { JSX } from '@solidjs/web';
import { tv, type VariantProps } from 'tailwind-variants';
import { cn } from '$lib/utils.js';

export const emptyMediaVariants = tv({
    base: 'mb-2 flex shrink-0 items-center justify-center [&_svg]:pointer-events-none [&_svg]:shrink-0',
    variants: {
        variant: {
            default: 'bg-transparent',
            icon: "flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground [&_svg:not([class*='size-'])]:size-4"
        }
    },
    defaultVariants: { variant: 'default' }
});

type Div = JSX.HTMLAttributes<HTMLDivElement>;
type MediaProps = Div & { variant?: VariantProps<typeof emptyMediaVariants>['variant'] };
export function Root(props: Div) {
    return <div {...props} data-slot="empty" class={cn(
        'flex w-full min-w-0 flex-1 flex-col items-center justify-center gap-4 rounded-xl border-dashed p-6 text-center text-balance',
        props.class
    )}>{props.children}</div>;
}
export function Header(props: Div) {
    return <div {...props} data-slot="empty-header"
        class={cn('flex max-w-sm flex-col items-center gap-2', props.class)}>{props.children}</div>;
}
export function Title(props: Div) {
    return <div {...props} data-slot="empty-title"
        class={cn('text-sm font-medium tracking-tight', props.class)}>{props.children}</div>;
}
export function Description(props: Div) {
    return <div {...props} data-slot="empty-description"
        class={cn('text-sm/relaxed text-muted-foreground [&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary', props.class)}>
        {props.children}
    </div>;
}
export function Content(props: Div) {
    return <div {...props} data-slot="empty-content"
        class={cn('flex w-full max-w-sm min-w-0 flex-col items-center gap-2.5 text-sm text-balance', props.class)}>
        {props.children}
    </div>;
}
export function Media(props: MediaProps) {
    return <div {...props} data-slot="empty-icon" data-variant={props.variant ?? 'default'}
        class={cn(emptyMediaVariants({ variant: props.variant }), props.class)}>
        {props.children}
    </div>;
}
export {
    Root as Empty, Header as EmptyHeader, Title as EmptyTitle,
    Description as EmptyDescription, Content as EmptyContent, Media as EmptyMedia
};
