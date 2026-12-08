import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

export interface PDFExportOptions {
  filename?: string;
  orientation?: 'portrait' | 'landscape';
  format?: 'letter' | 'a4';
  marginMm?: number;
  scale?: number;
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
  } = {}
): void {
  const { orientation = 'portrait', title = document.title } = options;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';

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
      size: ${orientation === 'landscape' ? 'landscape' : 'portrait'};
      margin: 8mm 10mm;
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
      font-size: 10pt !important;
      width: 100% !important;
      height: auto !important;
      min-height: 0 !important;
      overflow: visible !important;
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
    }
    .pdf-page:last-child {
      page-break-after: auto !important;
      break-after: auto !important;
    }
    table {
      width: 100% !important;
      border-collapse: collapse !important;
    }
    tr {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }
    th, td {
      border-color: #cbd5e1 !important;
    }
  `;

  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html>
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

  const triggerPrint = () => {
    try {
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
