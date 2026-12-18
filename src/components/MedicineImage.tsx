import { useEffect, useState } from 'react'
import { Pill } from 'lucide-react'
import './MedicineImage.css'

interface MedicineImageProps {
  src?: string | null
  alt: string
  className?: string
}

function MedicineImage({ src, alt, className = '' }: MedicineImageProps) {
  const [unavailable, setUnavailable] = useState(!src)

  useEffect(() => {
    setUnavailable(!src)
  }, [src])

  if (!src || unavailable) {
    return <span className={`medicine-image-placeholder ${className}`} role="img" aria-label={`${alt} image unavailable`}>
      <Pill size={20} aria-hidden="true" />
    </span>
  }

  return <img
    className={`medicine-image ${className}`}
    src={src}
    alt={alt}
    loading="lazy"
    referrerPolicy="no-referrer"
    onError={() => setUnavailable(true)}
  />
}

export default MedicineImage
