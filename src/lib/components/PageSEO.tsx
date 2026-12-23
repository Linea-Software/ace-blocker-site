import { Link, Meta, Title, Script } from '@solidjs/meta';
import { useLocation } from '@solidjs/router';
import { canonicalUrl } from '$lib/seo';

type Props = {
    title: string;
    description: string;
    jsonLd?: unknown;
};

/** Shared public route SEO metadata; page-specific tags replace root defaults. */
export default function PageSEO(props: Props) {
    const location = useLocation();
    const canonical = () => canonicalUrl(location.pathname);
    const safeJson = () => props.jsonLd === undefined
        ? undefined
        : JSON.stringify(props.jsonLd).replace(/</g, '\\u003c');
    return (
        <>
            <Title>{props.title}</Title>
            <Meta name="description" content={props.description} />
            <Meta property="og:title" content={props.title} />
            <Meta property="og:description" content={props.description} />
            <Meta property="og:url" content={canonical()} />
            <Meta name="twitter:title" content={props.title} />
            <Meta name="twitter:description" content={props.description} />
            {safeJson() && <Script type="application/ld+json">{safeJson()}</Script>}
        </>
    );
}
