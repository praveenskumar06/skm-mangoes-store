import { useState } from 'react';

function getSlugImagePath(name) {
  if (!name) return null;
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug ? `/assets/${slug}.webp` : null;
}

export default function ProductImage({
  product,
  className = 'w-full h-full object-cover',
  fallbackClassName = '',
}) {
  const [failedSrc, setFailedSrc] = useState(null);

  const src = product?.image
    ? `data:image/jpeg;base64,${product.image}`
    : getSlugImagePath(product?.name);

  if (!src || failedSrc === src) {
    return <span className={fallbackClassName}>🥭</span>;
  }

  return (
    <img
      src={src}
      alt={product?.name || 'Mango'}
      className={className}
      onError={() => setFailedSrc(src)}
    />
  );
}
