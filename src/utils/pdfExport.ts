import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

export interface PDFExportOptions {
  filename?: string;
  orientation?: 'portrait' | 'landscape';
  format?: 'letter' | 'a4';
  marginMm?: number;
  scale?: number;
  fitToSinglePage?: boolean;
  onProgress?: (current: number, total: number) => void;
}

/**
 * Utility to download an HTML element/container as a high-fidelity PDF document.
 * Handles both explicit multi-page sections (marked with .pdf-page class)
 * and continuous single/multi-page elements with auto-pagination.
 */
export async function downloadElementAsPDF(
  element: HTMLElement,
  options: PDFExportOptions = {}
): Promise<void> {
  const {
    filename = 'documento_oficial.pdf',
    orientation = 'portrait',
    format = 'letter',
    marginMm = 8,
    scale = 2,
    fitToSinglePage = false,
    onProgress
  } = options;

  const originalScrollTop = window.scrollY;
  element.classList.add('exporting-pdf');

  try {
    await new Promise((resolve) => setTimeout(resolve, 50));

    const pdf = new jsPDF({
      orientation,
      unit: 'mm',
      format,
      compress: true
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const printableWidth = pageWidth - marginMm * 2;
    const printableHeight = pageHeight - marginMm * 2;

    const pageElements = Array.from(element.querySelectorAll<HTMLElement>('.pdf-page'));

    if (pageElements.length > 0) {
      const total = pageElements.length;
      for (let i = 0; i < total; i++) {
        if (onProgress) onProgress(i + 1, total);
        const pageEl = pageElements[i];

        const canvas = await html2canvas(pageEl, {
          scale,
          useCORS: true,
          allowTaint: true,
          logging: false,
          backgroundColor: '#ffffff'
        });

        if (i > 0) {
          pdf.addPage(format, orientation);
        }

        const imgWidth = printableWidth;
        const imgHeight = (canvas.height * printableWidth) / canvas.width;

        if (imgHeight > printableHeight) {
          const scaledWidth = (canvas.width * printableHeight) / canvas.height;
          const offsetX = marginMm + (printableWidth - scaledWidth) / 2;
          const imgData = canvas.toDataURL('image/jpeg', 0.95);
          pdf.addImage(imgData, 'JPEG', offsetX, marginMm, scaledWidth, printableHeight);
        } else {
          const imgData = canvas.toDataURL('image/jpeg', 0.95);
          pdf.addImage(imgData, 'JPEG', marginMm, marginMm, imgWidth, imgHeight);
        }
      }
    } else if (fitToSinglePage) {
      // Clonar en un contenedor horizontal/vertical de ancho real de hoja para que el PDF salga igual de ancho, limpio y legible que al imprimir
      if (onProgress) onProgress(1, 1);

      const stagingWidth = orientation === 'landscape' ? 1280 : 860;
      const stagingStyle = document.createElement('style');
      stagingStyle.textContent = `
        .pdf-fit-staging,
        .pdf-fit-staging * {
          --bg-main: #ffffff !important;
          --bg-surface: #f8fafc !important;
          --bg-card: #ffffff !important;
          --text-main: #0f172a !important;
          --text-muted: #475569 !important;
          --border-subtle: #cbd5e1 !important;
          box-sizing: border-box !important;
        }
        .pdf-fit-staging {
          background: #ffffff !important;
          color: #0f172a !important;
          font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif !important;
          padding: 12px 16px !important;
        }
        .pdf-fit-staging .no-print {
          display: none !important;
        }
        .pdf-fit-staging .print-only {
          display: inline !important;
        }
        .pdf-fit-staging .glass-panel {
          background: #ffffff !important;
          box-shadow: none !important;
          border: none !important;
          padding: 0 !important;
          overflow: visible !important;
        }
        .pdf-fit-staging table {
          width: 100% !important;
          border-collapse: collapse !important;
          table-layout: fixed !important;
          background: #ffffff !important;
        }
        .pdf-fit-staging thead tr {
          background: #eef2ff !important;
          border-bottom: 2px solid #94a3b8 !important;
        }
        .pdf-fit-staging thead th {
          color: #1e293b !important;
          font-weight: 800 !important;
          padding: 8px 6px !important;
          font-size: 13px !important;
        }
        .pdf-fit-staging th,
        .pdf-fit-staging td {
          border: 1px solid #cbd5e1 !important;
          height: auto !important;
          padding: 4px 6px !important;
          vertical-align: middle !important;
        }
        .pdf-fit-staging td:first-child {
          background: #f8fafc !important;
          width: 112px !important;
          font-size: 11px !important;
        }
        .pdf-fit-staging td > div {
          min-height: 36px !important;
          padding: 4px 7px !important;
          border-radius: 6px !important;
          justify-content: center !important;
          height: 100% !important;
        }
        .pdf-fit-staging td[rowspan] {
          height: 100% !important;
        }
        .pdf-fit-staging td > div[style*="dashed"] {
          border: none !important;
          background: transparent !important;
          min-height: 26px !important;
        }
        .pdf-fit-staging td div {
          white-space: normal !important;
          overflow: visible !important;
          text-overflow: clip !important;
          max-width: none !important;
          word-break: break-word !important;
          line-height: 1.22 !important;
          font-size: 11.5px !important;
        }
        .pdf-fit-staging tr td[colspan] {
          background: #f1f5f9 !important;
          color: #475569 !important;
          padding: 4px 8px !important;
          font-size: 11px !important;
          font-weight: 700 !important;
        }
      `;

      const stagingWrapper = document.createElement('div');
      stagingWrapper.className = 'pdf-fit-staging';
      stagingWrapper.setAttribute('data-theme', 'light');
      stagingWrapper.style.position = 'fixed';
      stagingWrapper.style.left = '-12000px';
      stagingWrapper.style.top = '0';
      stagingWrapper.style.width = `${stagingWidth}px`;
      stagingWrapper.style.zIndex = '-1';
      stagingWrapper.innerHTML = element.innerHTML;

      document.head.appendChild(stagingStyle);
      document.body.appendChild(stagingWrapper);

      try {
        // Esperar un breve frame para que las imágenes/logos y el layout ancho se rendericen
        await new Promise((resolve) => setTimeout(resolve, 100));

        const captureWidth = Math.max(stagingWidth, stagingWrapper.scrollWidth);
        const captureHeight = stagingWrapper.scrollHeight;

        const canvas = await html2canvas(stagingWrapper, {
          scale,
          useCORS: true,
          allowTaint: true,
          logging: false,
          backgroundColor: '#ffffff',
          width: captureWidth,
          height: captureHeight,
          windowWidth: captureWidth,
          windowHeight: captureHeight
        });

        let finalWidth = printableWidth;
        let finalHeight = (canvas.height * printableWidth) / canvas.width;

        if (finalHeight > printableHeight) {
          finalHeight = printableHeight;
          finalWidth = (canvas.width * printableHeight) / canvas.height;
        }

        const offsetX = marginMm + (printableWidth - finalWidth) / 2;
        const offsetY = marginMm;
        const imgData = canvas.toDataURL('image/jpeg', 0.96);
        pdf.addImage(imgData, 'JPEG', offsetX, offsetY, finalWidth, finalHeight);
      } finally {
        if (document.body.contains(stagingWrapper)) document.body.removeChild(stagingWrapper);
        if (document.head.contains(stagingStyle)) document.head.removeChild(stagingStyle);
      }
    } else {
      if (onProgress) onProgress(1, 1);
      const canvas = await html2canvas(element, {
        scale,
        useCORS: true,
        allowTaint: true,
        logging: false,
        backgroundColor: '#ffffff'
      });

      const imgWidth = printableWidth;
      const imgHeight = (canvas.height * printableWidth) / canvas.width;

      if (imgHeight <= printableHeight) {
        const imgData = canvas.toDataURL('image/jpeg', 0.95);
        pdf.addImage(imgData, 'JPEG', marginMm, marginMm, imgWidth, imgHeight);
      } else {
        const pageCanvasHeight = (canvas.width * printableHeight) / printableWidth;
        let renderedHeight = 0;
        let pageIndex = 0;
        const totalEstimatedPages = Math.ceil(canvas.height / pageCanvasHeight);

        while (renderedHeight < canvas.height) {
          if (onProgress) onProgress(pageIndex + 1, totalEstimatedPages);
          if (pageIndex > 0) {
            pdf.addPage(format, orientation);
          }

          const sliceHeight = Math.min(pageCanvasHeight, canvas.height - renderedHeight);

          const sliceCanvas = document.createElement('canvas');
          sliceCanvas.width = canvas.width;
          sliceCanvas.height = sliceHeight;

          const sliceCtx = sliceCanvas.getContext('2d');
          if (sliceCtx) {
            sliceCtx.fillStyle = '#ffffff';
            sliceCtx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
            sliceCtx.drawImage(
              canvas,
              0,
              renderedHeight,
              canvas.width,
              sliceHeight,
              0,
              0,
              canvas.width,
              sliceHeight
            );

            const sliceImgHeight = (sliceHeight * printableWidth) / canvas.width;
            const sliceImgData = sliceCanvas.toDataURL('image/jpeg', 0.95);
            pdf.addImage(sliceImgData, 'JPEG', marginMm, marginMm, printableWidth, sliceImgHeight);
          }

          renderedHeight += sliceHeight;
          pageIndex++;
        }
      }
    }

    const cleanFilename = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
    pdf.save(cleanFilename);
  } finally {
    element.classList.remove('exporting-pdf');
    window.scrollTo(0, originalScrollTop);
  }
}

/**
 * Universal browser print helper using an isolated, zero-scroll iframe.
 * Completely eliminates blank page displacement, Chrome scroll offsets,
 * and sets the orientation (landscape / portrait) automatically.
 */
export function printElement(
  element: HTMLElement,
  options: {
    orientation?: 'portrait' | 'landscape';
    title?: string;
    fitToSinglePage?: boolean;
  } = {}
): void {
  const { orientation = 'portrait', title = document.title, fitToSinglePage = false } = options;

  // Dimensiones reales en px (96dpi) del área imprimible de hoja Carta con márgenes
  const targetWidthPx = orientation === 'landscape' ? 1020 : 750;
  const targetHeightPx = orientation === 'landscape' ? 745 : 990;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = `${targetWidthPx}px`;
  iframe.style.height = `${targetHeightPx}px`;
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';

  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    window.print();
    return;
  }

  // Gather stylesheets from the host document
  let stylesHtml = '';
  document.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => {
    stylesHtml += node.outerHTML;
  });

  const pageRule = `
    @page {
      size: letter ${orientation === 'landscape' ? 'landscape' : 'portrait'};
      margin: ${fitToSinglePage ? '7mm 8mm' : '8mm 10mm'};
    }
    :root, [data-theme="light"], [data-theme="dark"] {
      --bg-main: #ffffff !important;
      --bg-surface: #f8fafc !important;
      --bg-card: #ffffff !important;
      --text-main: #0f172a !important;
      --text-muted: #475569 !important;
      --border-subtle: #cbd5e1 !important;
    }
    *, *::before, *::after {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      box-sizing: border-box !important;
    }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      color: #0f172a !important;
      font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif !important;
      font-size: ${fitToSinglePage ? '11px' : '10pt'} !important;
      width: 100% !important;
      height: auto !important;
      min-height: 0 !important;
      overflow: visible !important;
    }
    .print-root {
      width: 100% !important;
      margin: 0 auto !important;
      background: #ffffff !important;
      color: #0f172a !important;
    }
    .glass-panel {
      background: #ffffff !important;
      box-shadow: none !important;
      border: none !important;
      overflow: visible !important;
      padding: ${fitToSinglePage ? '4px 2px' : '10px'} !important;
    }
    .no-print {
      display: none !important;
    }
    .print-only {
      display: block !important;
    }
    textarea {
      display: none !important;
    }
    .page-break {
      page-break-before: always !important;
      break-before: page !important;
      height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      display: block !important;
    }
    .pdf-page {
      page-break-after: always !important;
      break-after: page !important;
      margin: 0 auto !important;
      box-shadow: none !important;
      border-radius: 0 !important;
      max-width: none !important;
      width: 100% !important;
      padding: 6px 4px !important;
    }
    .pdf-page:last-child {
      page-break-after: auto !important;
      break-after: auto !important;
    }
    table {
      width: 100% !important;
      border-collapse: collapse !important;
      table-layout: ${fitToSinglePage ? 'fixed' : 'auto'} !important;
      background: #ffffff !important;
    }
    .pdf-page [style*="grid-template-columns"],
    .print-root .pdf-page [style*="grid-template-columns"] {
      display: grid !important;
    }
    tr {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    th, td {
      border-color: #cbd5e1 !important;
      ${fitToSinglePage ? 'border: 1px solid #cbd5e1 !important; height: auto !important; padding: 4px 5px !important; vertical-align: middle !important;' : ''}
    }
    ${fitToSinglePage ? `
    .print-root thead tr {
      background: #eef2ff !important;
      border-bottom: 2px solid #94a3b8 !important;
    }
    .print-root thead th {
      color: #1e293b !important;
      font-weight: 800 !important;
      padding: 7px 6px !important;
      font-size: 11px !important;
    }
    .print-root h2 {
      font-size: 16px !important;
      color: #0f172a !important;
      margin: 2px 0 0 0 !important;
    }
    .print-root .badge {
      font-size: 11px !important;
      padding: 4px 10px !important;
    }
    .print-root td > div {
      min-height: 36px !important;
      padding: 4px 6px !important;
      border-radius: 6px !important;
      justify-content: center !important;
      height: 100% !important;
    }
    .print-root td[rowspan] {
      height: 100% !important;
    }
    .print-root td > div[style*="dashed"] {
      border: none !important;
      background: transparent !important;
      min-height: 28px !important;
    }
    .print-root td div {
      white-space: normal !important;
      overflow: visible !important;
      text-overflow: clip !important;
      max-width: none !important;
      word-break: break-word !important;
      line-height: 1.22 !important;
    }
    .print-root td:first-child {
      background: #f8fafc !important;
      font-size: 10px !important;
      width: 98px !important;
    }
    .print-root tr td[colspan] {
      background: #f1f5f9 !important;
      color: #475569 !important;
      padding: 4px 6px !important;
      font-size: 10px !important;
      font-weight: 700 !important;
    }
    ` : ''}
  `;

  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html data-theme="light">
      <head>
        <meta charset="utf-8" />
        <title>${title}</title>
        ${stylesHtml}
        <style>${pageRule}</style>
      </head>
      <body>
        <div class="print-root">
          ${element.innerHTML}
        </div>
      </body>
    </html>
  `);
  doc.close();

  let printed = false;
  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    try {
      // Si hay páginas explícitas .pdf-page, ajustar cada una para que quepa exactamente en 1 hoja (idéntico a Descargar PDF)
      const pdfPages = doc.body ? Array.from(doc.querySelectorAll<HTMLElement>('.pdf-page')) : [];
      if (pdfPages.length > 0 && !fitToSinglePage) {
        pdfPages.forEach((pageEl) => {
          const pH = pageEl.scrollHeight;
          const pW = pageEl.scrollWidth;
          const sH = pH > targetHeightPx ? targetHeightPx / pH : 1;
          const sW = pW > targetWidthPx ? targetWidthPx / pW : 1;
          const best = Math.max(0.55, Math.min(sH, sW, 1));
          if (best < 0.99) {
            if (sW >= 1) {
              pageEl.style.setProperty('width', `${Math.round(targetWidthPx / best)}px`, 'important');
            }
            (pageEl.style as any).zoom = String(Number(best.toFixed(3)));
          }
        });
      }

      // Si se solicita ajustar a una sola página, medir en el ancho real del papel y escalar suavemente solo si excede
      if (fitToSinglePage && doc.body) {
        const rootEl = doc.querySelector('.print-root') as HTMLElement | null;
        if (rootEl) {
          const contentHeight = rootEl.scrollHeight;
          const contentWidth = rootEl.scrollWidth;
          const scaleH = contentHeight > targetHeightPx ? targetHeightPx / contentHeight : 1;
          const scaleW = contentWidth > targetWidthPx ? targetWidthPx / contentWidth : 1;
          const bestScale = Math.max(0.35, Math.min(scaleH, scaleW, 1));
          if (bestScale < 0.99) {
            if (scaleW >= 1) {
              // Mantener el 100% del ancho útil de la hoja cuando solo se escaló por altura
              rootEl.style.setProperty('width', `${Math.round(targetWidthPx / bestScale)}px`, 'important');
            }
            (rootEl.style as any).zoom = String(Number(bestScale.toFixed(3)));
          }
        }
      }
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (e) {
      console.error('Error al imprimir iframe:', e);
      window.print();
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 2500);
    }
  };

  const images = Array.from(doc.images);
  if (images.length === 0) {
    setTimeout(triggerPrint, 150);
  } else {
    let loadedCount = 0;
    const checkAllLoaded = () => {
      loadedCount++;
      if (loadedCount >= images.length) {
        setTimeout(triggerPrint, 100);
      }
    };
    images.forEach((img) => {
      if (img.complete) {
        checkAllLoaded();
      } else {
        img.onload = checkAllLoaded;
        img.onerror = checkAllLoaded;
      }
    });
    setTimeout(triggerPrint, 800);
  }
}
