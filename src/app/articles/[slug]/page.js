import React from "react";
import { db } from "@/lib/db";
import { content, contentCategory, user } from "@/db/schema";
import { eq, ne, desc, and } from "drizzle-orm";
import { notFound } from "next/navigation";
import ArticleDetailClient from "./ArticleDetailClient";
import { resolveImageUrl } from "@/lib/imageUrl";

export const dynamic = "force-dynamic";

const SITE_URL = process.env.NEXTAUTH_URL || "https://sreupnjatim.com";

export async function generateMetadata({ params, searchParams }) {
  const { slug } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const requestedLang = resolvedSearchParams?.lang; // 'id' | 'en' | undefined
  
  const articleQuery = await db.select({
    id: content.id,
    title: content.title,
    titleId: content.titleId,
    body: content.body,
    bodyId: content.bodyId,
    imageUrl: content.imageUrl,
    createdAt: content.createdAt,
    categoryName: contentCategory.name,
    authorName: user.name,
  })
  .from(content)
  .leftJoin(user, eq(content.updatedById, user.id))
  .leftJoin(contentCategory, eq(content.categoryId, contentCategory.id))
  .where(eq(content.slug, slug))
  .limit(1);

  const data = articleQuery[0];

  if (!data) {
    return { 
      title: "Artikel Tidak Ditemukan | SRE UPN Veteran Jawa Timur",
      robots: { index: false, follow: false }
    };
  }

  const hasBilingual = Boolean(data.titleId && data.bodyId);
  const isIndonesian = requestedLang === "id" && data.titleId;

  // Active language text based on query / default
  const activeTitle = isIndonesian ? (data.titleId || data.title) : (data.title || data.titleId);
  const activeBody = isIndonesian ? (data.bodyId || data.body) : (data.body || data.bodyId);

  const plainText = (activeBody || "").replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
  const description = plainText.substring(0, 165) + (plainText.length > 165 ? "..." : "");
  const resolvedCoverUrl = data.imageUrl ? resolveImageUrl(data.imageUrl) : "";
  const absoluteCoverUrl = resolvedCoverUrl 
    ? (resolvedCoverUrl.startsWith("http") ? resolvedCoverUrl : `${SITE_URL}${resolvedCoverUrl}`) 
    : `${SITE_URL}/favicon-512.png`;

  // Dynamic meta title:
  // If user requests a specific language, use that language's title.
  // If viewing default canonical URL and article has both languages, include both for maximum discoverability in search engines.
  let pageTitle = `${activeTitle} | SRE UPN Veteran Jawa Timur`;
  if (!requestedLang && hasBilingual && data.title !== data.titleId) {
    pageTitle = `${data.title} (${data.titleId}) | SRE UPN Veteran Jawa Timur`;
  }

  const keywords = [
    data.title,
    ...(data.titleId ? [data.titleId] : []),
    data.categoryName || "Energi Terbarukan",
    "SRE UPN Veteran Jawa Timur",
    "SRE UPNVJT",
    "Society of Renewable Energy",
    "Clean Energy Transition",
    "Transisi Energi Bersih",
    "Energi Terbarukan Indonesia",
    "EBT Indonesia",
    "Renewable Energy Indonesia"
  ];

  return {
    title: pageTitle,
    description: description || "Artikel wawasan transisi energi bersih dan terbarukan dari Society of Renewable Energy UPN Veteran Jawa Timur.",
    keywords,
    authors: [{ name: data.authorName || "Editorial Team SRE UPNVJT" }],
    creator: data.authorName || "SRE UPN Veteran Jawa Timur",
    publisher: "SRE UPN Veteran Jawa Timur",
    alternates: {
      canonical: `/articles/${slug}`,
      ...(hasBilingual ? {
        languages: {
          'en': `/articles/${slug}?lang=en`,
          'id': `/articles/${slug}?lang=id`,
          'x-default': `/articles/${slug}`,
        }
      } : {}),
    },
    openGraph: {
      title: activeTitle,
      description: description,
      url: `${SITE_URL}/articles/${slug}${requestedLang ? `?lang=${requestedLang}` : ''}`,
      siteName: "SRE UPN Veteran Jawa Timur",
      locale: isIndonesian ? "id_ID" : "en_US",
      alternateLocale: hasBilingual ? (isIndonesian ? ["en_US"] : ["id_ID"]) : undefined,
      type: "article",
      publishedTime: data.createdAt ? new Date(data.createdAt).toISOString() : undefined,
      authors: [data.authorName || "SRE UPN Veteran Jawa Timur"],
      images: [
        {
          url: absoluteCoverUrl,
          width: 1200,
          height: 630,
          alt: activeTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: activeTitle,
      description: description,
      images: [absoluteCoverUrl],
      creator: "@sreupnvjt",
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
  };
}

export default async function ContentDetailPage({ params, searchParams }) {
  const { slug } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const requestedLang = resolvedSearchParams?.lang;

  // 1. Fetch current article
  const articleQuery = await db.select({
    id: content.id,
    title: content.title,
    titleId: content.titleId,
    slug: content.slug,
    body: content.body,
    bodyId: content.bodyId,
    imageUrl: content.imageUrl,
    isPublished: content.isPublished,
    createdAt: content.createdAt,
    category: {
      id: contentCategory.id,
      name: contentCategory.name,
      slug: contentCategory.slug,
      color: contentCategory.color,
    },
    author: {
      name: user.name,
      profilePictureUrl: user.profilePictureUrl
    }
  })
  .from(content)
  .leftJoin(user, eq(content.updatedById, user.id))
  .leftJoin(contentCategory, eq(content.categoryId, contentCategory.id))
  .where(eq(content.slug, slug))
  .limit(1);

  const articleData = articleQuery[0];

  if (!articleData || !articleData.isPublished) {
    notFound();
  }

  // 2. Fetch up to 3 related / latest articles
  const relatedQuery = await db.select({
    id: content.id,
    title: content.title,
    titleId: content.titleId,
    slug: content.slug,
    body: content.body,
    bodyId: content.bodyId,
    imageUrl: content.imageUrl,
    createdAt: content.createdAt,
    category: {
      id: contentCategory.id,
      name: contentCategory.name,
      slug: contentCategory.slug,
      color: contentCategory.color,
    },
    author: {
      name: user.name,
    }
  })
  .from(content)
  .leftJoin(user, eq(content.updatedById, user.id))
  .leftJoin(contentCategory, eq(content.categoryId, contentCategory.id))
  .where(and(eq(content.isPublished, true), ne(content.slug, slug)))
  .orderBy(desc(content.createdAt))
  .limit(3);

  // 3. Automated JSON-LD Schema (Google Article & NewsArticle Structured Data)
  const isIndonesian = requestedLang === "id" && articleData.titleId;
  const activeTitle = isIndonesian ? (articleData.titleId || articleData.title) : (articleData.title || articleData.titleId);
  const secondaryTitle = isIndonesian ? articleData.title : articleData.titleId;
  const activeBody = isIndonesian ? (articleData.bodyId || articleData.body) : (articleData.body || articleData.bodyId);

  const plainText = (activeBody || "").replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
  const description = plainText.substring(0, 165) + (plainText.length > 165 ? "..." : "");
  const resolvedCoverUrl = articleData.imageUrl ? resolveImageUrl(articleData.imageUrl) : "";
  const absoluteCoverUrl = resolvedCoverUrl 
    ? (resolvedCoverUrl.startsWith("http") ? resolvedCoverUrl : `${SITE_URL}${resolvedCoverUrl}`) 
    : `${SITE_URL}/favicon-512.png`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    "headline": activeTitle,
    ...(secondaryTitle && secondaryTitle !== activeTitle ? {
      "alternativeHeadline": secondaryTitle
    } : {}),
    "description": description,
    "inLanguage": articleData.titleId && articleData.bodyId ? ["en-US", "id-ID"] : (isIndonesian ? "id-ID" : "en-US"),
    "image": [absoluteCoverUrl],
    "datePublished": articleData.createdAt ? new Date(articleData.createdAt).toISOString() : new Date().toISOString(),
    "dateModified": articleData.createdAt ? new Date(articleData.createdAt).toISOString() : new Date().toISOString(),
    "author": [{
      "@type": "Person",
      "name": articleData.author?.name || "SRE Editorial Team"
    }],
    "publisher": {
      "@type": "Organization",
      "name": "Society of Renewable Energy UPN Veteran Jawa Timur",
      "url": SITE_URL,
      "logo": {
        "@type": "ImageObject",
        "url": `${SITE_URL}/icon-512.png`
      }
    },
    "mainEntityOfPage": {
      "@type": "WebPage",
      "@id": `${SITE_URL}/articles/${articleData.slug}${requestedLang ? `?lang=${requestedLang}` : ''}`
    }
  };

  return (
    <>
      {/* Automated Google Rich Snippets / Structured Data */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ArticleDetailClient 
        articleData={articleData} 
        relatedArticles={relatedQuery} 
        initialLang={requestedLang} 
      />
    </>
  );
}
