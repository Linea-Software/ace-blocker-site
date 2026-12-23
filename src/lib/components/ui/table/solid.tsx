import type { JSX } from '@solidjs/web';
import { cn } from '$lib/utils.js';

export function Root(props: JSX.HTMLAttributes<HTMLTableElement>) {
    return (
        <div data-slot="table-container" class="relative w-full overflow-x-auto">
            <table {...props} data-slot="table" class={cn('w-full caption-bottom text-sm', props.class)}>
                {props.children}
            </table>
        </div>
    );
}

export function Header(props: JSX.HTMLAttributes<HTMLTableSectionElement>) {
    return <thead {...props} data-slot="table-header" class={cn('[&_tr]:border-b', props.class)}>{props.children}</thead>;
}
export function Body(props: JSX.HTMLAttributes<HTMLTableSectionElement>) {
    return <tbody {...props} data-slot="table-body" class={cn('[&_tr:last-child]:border-0', props.class)}>{props.children}</tbody>;
}
export function Footer(props: JSX.HTMLAttributes<HTMLTableSectionElement>) {
    return <tfoot {...props} data-slot="table-footer" class={cn('border-t bg-muted/50 font-medium [&>tr]:last:border-b-0', props.class)}>{props.children}</tfoot>;
}
export function Row(props: JSX.HTMLAttributes<HTMLTableRowElement>) {
    return <tr {...props} data-slot="table-row"
        class={cn('border-b transition-colors data-[state=selected]:bg-muted hover:[&>th,&>td]:bg-muted/50', props.class)}>
        {props.children}
    </tr>;
}
export function Head(props: JSX.ThHTMLAttributes<HTMLTableCellElement>) {
    return <th {...props} data-slot="table-head"
        class={cn('h-10 bg-clip-padding px-2 text-start align-middle font-medium whitespace-nowrap text-foreground [&:has([role=checkbox])]:pe-0', props.class)}>
        {props.children}
    </th>;
}
export function Cell(props: JSX.TdHTMLAttributes<HTMLTableCellElement>) {
    return <td {...props} data-slot="table-cell"
        class={cn('bg-clip-padding p-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pe-0', props.class)}>
        {props.children}
    </td>;
}
export function Caption(props: JSX.HTMLAttributes<HTMLTableCaptionElement>) {
    return <caption {...props} data-slot="table-caption" class={cn('mt-4 text-sm text-muted-foreground', props.class)}>{props.children}</caption>;
}
export {
    Root as Table, Header as TableHeader, Body as TableBody, Footer as TableFooter,
    Row as TableRow, Head as TableHead, Cell as TableCell, Caption as TableCaption
};
