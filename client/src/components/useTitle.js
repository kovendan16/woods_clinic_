import { useEffect } from 'react';

/** Keeps the browser tab title in step when moving between pages. */
export default function useTitle(title, description) {
  useEffect(() => {
    document.title = title ? `${title} | Woods Clinic` : 'Woods Clinic | Flower Medicine & Homeopathy in Chennai';
    if (description) {
      let m = document.querySelector('meta[name="description"]');
      if (!m) {
        m = document.createElement('meta');
        m.name = 'description';
        document.head.appendChild(m);
      }
      m.content = description;
    }
  }, [title, description]);
}
