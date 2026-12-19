import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import type { Ingredient, RecipeRecord } from '../types/recipe';

interface PdfExportOptions {
  record: RecipeRecord;
  dishTitle: string;
  imageUrl: string;
  showBeginnerGuide: boolean;
  groundingPct: number;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeFileSlug(title: string): string {
  const cleaned = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || 'andaaz-se-recipe';
}

async function fetchAsDataUrl(url: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:')) return url;
  try {
    const isRelative = url.startsWith('/');
    const response = await fetch(url, isRelative ? undefined : { mode: 'cors' });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!blob.size) return null;
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

async function resolveSafeImageDataUrl(primaryUrl: string): Promise<string | null> {
  const primary = await fetchAsDataUrl(primaryUrl);
  if (primary) return primary;
  return fetchAsDataUrl('/dishes/sambar.jpg');
}

function groupIngredients(ingredients: Ingredient[]): Array<{ group: string; items: Ingredient[] }> {
  const groups: Array<{ group: string; items: Ingredient[] }> = [];
  for (const ing of ingredients) {
    const label = ing.group?.trim() || 'Ingredients';
    const existing = groups.find((g) => g.group.toLowerCase() === label.toLowerCase());
    if (existing) {
      existing.items.push(ing);
    } else {
      groups.push({ group: label, items: [ing] });
    }
  }
  return groups;
}

function buildSectionElement(html: string): HTMLDivElement {
  const el = document.createElement('div');
  el.style.width = '760px';
  el.style.background = '#FFFDF8';
  el.style.color = '#2D1F18';
  el.style.fontFamily =
    "Georgia, 'Nirmala UI', 'Noto Sans Tamil', 'Noto Sans Devanagari', 'Segoe UI', sans-serif";
  el.style.boxSizing = 'border-box';
  el.innerHTML = html;
  return el;
}

function renderIngredientRowHtml(ing: Ingredient, showBeginnerGuide: boolean): string {
  const hasEst = Boolean(showBeginnerGuide && ing.beginnerEstimate);
  const spoken =
    ing.spokenQuantity && ing.spokenQuantity !== 'not specified' ? ing.spokenQuantity : null;

  const qtyHtml = hasEst
    ? `<div style="text-align:right;font-family:'Segoe UI',sans-serif;flex-shrink:0;">
         <div style="font-size:11.5px;font-weight:700;color:#2E5A44;">${escapeHtml(ing.beginnerEstimate || '')}</div>
         <div style="font-size:9.5px;font-style:italic;color:#6E5A4D;">${escapeHtml(spoken ? `spoken: ${spoken}` : 'spoken: unstated')}</div>
       </div>`
    : `<span style="background:${ing.isVague ? '#FDF2DA' : '#E6F2EC'};color:${ing.isVague ? '#943B1D' : '#2E5A44'};border-radius:999px;padding:2px 8px;font-family:'Segoe UI',sans-serif;font-size:10px;font-weight:700;flex-shrink:0;">${escapeHtml(ing.spokenQuantity)}</span>`;

  return `
    <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:4.5px 0;border-bottom:1px solid #EDE3D5;">
      <span style="font-family:'Segoe UI',sans-serif;font-size:12px;font-weight:600;color:#2D1F18;">${escapeHtml(ing.name)}</span>
      ${qtyHtml}
    </div>
  `;
}

/**
 * Generates and downloads a standardized, clean A4 cookbook PDF recipe card.
 * Flows ingredients and steps continuously so Page 1 is never left blank and no line clips across pages.
 */
export async function downloadRecipeCardPdf(
  options: PdfExportOptions
): Promise<{ fileName: string; sizeBytes: number }> {
  const { record, dishTitle, imageUrl, showBeginnerGuide, groundingPct } = options;
  const structured = record.structuredRecipe;
  const safeImageData = await resolveSafeImageDataUrl(imageUrl);
  const grouped = structured ? groupIngredients(structured.ingredients) : [];

  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-99999px';
  host.style.top = '0';
  host.style.width = '760px';
  host.style.background = '#FFFDF8';
  host.style.pointerEvents = 'none';
  document.body.appendChild(host);

  try {
    const blocks: HTMLDivElement[] = [];

    // 1. Compact Standardized Masthead
    const metaPills = [
      `${structured?.ingredients.length ?? 0} Ingredients`,
      `${structured?.steps.length ?? 0} Steps`,
      structured?.servings ? `Serves: ${structured.servings}` : null,
      structured?.prepTime ? `Prep: ${structured.prepTime}` : null,
      structured?.cookTime ? `Cook: ${structured.cookTime}` : null,
      `${groundingPct}% Spoken Grounded`,
    ].filter((x): x is string => Boolean(x));

    const imageHtml = safeImageData
      ? `<div style="width:220px;height:148px;border-radius:12px;overflow:hidden;border:1px solid #DFD3C3;flex-shrink:0;background:#F5EFE4;">
           <img src="${safeImageData}" style="width:100%;height:100%;object-fit:cover;display:block;" />
         </div>`
      : '';

    blocks.push(
      buildSectionElement(`
        <div style="border:1.5px solid #DFD3C3;border-radius:14px;padding:16px 20px;background:#FFFDF8;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:18px;">
            <div style="flex:1;min-width:0;">
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:7px;font-family:'Segoe UI',sans-serif;">
                <span style="background:#F7EFE4;border:1px solid #DFD3C3;color:#2D1F18;border-radius:999px;padding:2px 9px;font-size:9.5px;font-weight:700;">${escapeHtml(record.category)}</span>
                <span style="background:#2D1F18;color:#FFFFFF;border-radius:999px;padding:2px 9px;font-size:9.5px;font-weight:700;">${escapeHtml(record.languageMode)}</span>
                <span style="background:#E6F2EC;color:#2E5A44;border-radius:999px;padding:2px 9px;font-size:9.5px;font-weight:700;">Andaaz Se Cookbook Card</span>
              </div>
              <h1 style="margin:0;font-size:25px;line-height:1.18;font-weight:700;color:#2D1F18;">${escapeHtml(dishTitle)}</h1>
              <div style="margin-top:4px;font-family:'Segoe UI',sans-serif;font-size:10.5px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#B84C28;">
                Preserved from ${escapeHtml(record.speakerName)}'s voice
              </div>
              ${
                structured?.summary
                  ? `<p style="margin:7px 0 0;font-family:'Segoe UI',sans-serif;font-size:12px;line-height:1.45;color:#624E42;">${escapeHtml(structured.summary)}</p>`
                  : ''
              }
              <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:9px;font-family:'Segoe UI',sans-serif;">
                ${metaPills
                  .map(
                    (pill) =>
                      `<span style="background:#FAF4EA;border:1px solid #DFD3C3;border-radius:999px;padding:2.5px 8.5px;font-size:10px;font-weight:700;color:#2D1F18;">${escapeHtml(pill)}</span>`
                  )
                  .join('')}
              </div>
            </div>
            ${imageHtml}
          </div>
        </div>
      `)
    );

    // 2. Standardized Flowing Ingredients (2-column compact row chunks so Page 1 ALWAYS fills cleanly)
    if (structured && structured.ingredients.length > 0) {
      const flatRows: Array<{ groupHeader?: string; item: Ingredient }> = [];
      for (const grp of grouped) {
        grp.items.forEach((item, idx) => {
          flatRows.push({
            groupHeader: grouped.length > 1 && idx === 0 ? grp.group : undefined,
            item,
          });
        });
      }

      blocks.push(
        buildSectionElement(`
          <div style="padding:10px 4px 4px;border-bottom:2px solid #C75D38;margin-top:2px;">
            <div style="font-family:'Segoe UI',sans-serif;font-size:9.5px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#B84C28;">
              Ingredients (${structured.ingredients.length})
            </div>
            <h2 style="margin:1px 0 0;font-size:17px;font-weight:700;color:#2D1F18;">What You'll Need</h2>
          </div>
        `)
      );

      // Pair items cleanly into 2-column rows in small chunks of 6 items (3 row-pairs per slice)
      const sliceSize = 6;
      for (let i = 0; i < flatRows.length; i += sliceSize) {
        const chunk = flatRows.slice(i, i + sliceSize);
        const cellsHtml = chunk
          .map((entry) => {
            const headerHtml = entry.groupHeader
              ? `<div style="font-family:'Segoe UI',sans-serif;font-size:9.5px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#2E5A44;margin-bottom:2px;margin-top:2px;">${escapeHtml(entry.groupHeader)}</div>`
              : '';
            return `<div>${headerHtml}${renderIngredientRowHtml(entry.item, showBeginnerGuide)}</div>`;
          })
          .join('');

        blocks.push(
          buildSectionElement(`
            <div style="padding:2px 4px;">
              <div style="display:grid;grid-template-columns:1fr 1fr;column-gap:26px;row-gap:3px;align-items:end;">
                ${cellsHtml}
              </div>
            </div>
          `)
        );
      }
    }

    // 3. Standardized Preparation Method Header + Continuous Step Blocks (no awkward bordered split cards)
    if (structured && structured.steps.length > 0) {
      blocks.push(
        buildSectionElement(`
          <div style="padding:12px 4px 4px;border-bottom:2px solid #2E5A44;">
            <div style="font-family:'Segoe UI',sans-serif;font-size:9.5px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#2E5A44;">
              Step-by-Step Method (${structured.steps.length} Steps)
            </div>
            <h2 style="margin:1px 0 0;font-size:17px;font-weight:700;color:#2D1F18;">Preparation &amp; Cooking Instructions</h2>
          </div>
        `)
      );

      for (const step of structured.steps) {
        const timing = step.explicitTiming || (showBeginnerGuide ? step.beginnerTimingHint : null);
        const badges: string[] = [];
        if (timing) badges.push(`Time: ${timing}`);
        for (const cue of step.sensoryCues || []) {
          badges.push(`Cue: ${cue}`);
        }

        blocks.push(
          buildSectionElement(`
            <div style="display:flex;gap:11px;padding:6.5px 4px;border-bottom:1px solid #EDE3D5;">
              <div style="width:22px;height:22px;border-radius:999px;background:#C75D38;color:#FFFFFF;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;flex-shrink:0;margin-top:2px;">
                ${step.stepNumber}
              </div>
              <div style="flex:1;">
                <div style="font-family:'Segoe UI',sans-serif;font-size:12.5px;line-height:1.45;color:#2D1F18;">${escapeHtml(step.instruction)}</div>
                ${
                  badges.length > 0
                    ? `<div style="margin-top:3px;font-family:'Segoe UI',sans-serif;font-size:10.5px;font-weight:600;color:#2E5A44;">${badges.map(escapeHtml).join('  •  ')}</div>`
                    : ''
                }
              </div>
            </div>
          `)
        );
      }
    }

    // 4. Unified Tips + Notes + Glossary Footer
    if (
      structured &&
      (structured.cookingTips.length > 0 ||
        structured.aiOrganizedNotes.length > 0 ||
        (structured.bilingualGlosses && structured.bilingualGlosses.length > 0))
    ) {
      const tipsHtml =
        structured.cookingTips.length > 0
          ? `<div style="border-left:4px solid #E2A336;background:#FAF4EA;border-radius:10px;padding:10px 14px;margin-bottom:8px;">
               <div style="font-family:'Segoe UI',sans-serif;font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#2D1F18;">Chef's Tips &amp; Kitchen Wisdom</div>
               <ul style="margin:5px 0 0;padding-left:16px;font-family:'Segoe UI',sans-serif;font-size:11.5px;line-height:1.45;color:#2D1F18;">
                 ${structured.cookingTips.map((t) => `<li style="margin-bottom:2px;">${escapeHtml(t)}</li>`).join('')}
               </ul>
             </div>`
          : '';

      const notesHtml =
        structured.aiOrganizedNotes.length > 0
          ? `<div style="background:#F7F2EA;border:1px solid #DFD3C3;border-radius:10px;padding:9px 14px;margin-bottom:8px;">
               <div style="font-family:'Segoe UI',sans-serif;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#2E5A44;">Archivist Notes</div>
               <ul style="margin:4px 0 0;padding-left:16px;font-family:'Segoe UI',sans-serif;font-size:11px;line-height:1.4;color:#5A463A;">
                 ${structured.aiOrganizedNotes.map((n) => `<li style="margin-bottom:2px;">${escapeHtml(n)}</li>`).join('')}
               </ul>
             </div>`
          : '';

      const glosses = structured.bilingualGlosses || [];
      const glossHtml =
        glosses.length > 0
          ? `<div style="font-family:'Segoe UI',sans-serif;font-size:10.5px;color:#5A463A;line-height:1.45;">
               <strong style="color:#2D1F18;">Culinary Glossary:</strong>
               ${glosses
                 .slice(0, 10)
                 .map((g) => `"${escapeHtml(g.originalPhrase)}" → ${escapeHtml(g.englishMeaning)}`)
                 .join('  •  ')}
             </div>`
          : '';

      blocks.push(
        buildSectionElement(`
          <div style="padding-top:10px;">
            ${tipsHtml}
            ${notesHtml}
            ${glossHtml}
          </div>
        `)
      );
    }

    for (const block of blocks) {
      host.appendChild(block);
    }

    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    const pageWidthMm = pdf.internal.pageSize.getWidth();
    const pageHeightMm = pdf.internal.pageSize.getHeight();
    const marginMm = 10;
    const contentWidthMm = pageWidthMm - marginMm * 2;
    const maxBlockHeightMm = pageHeightMm - marginMm * 2;
    const gapMm = 2.2;
    let cursorY = marginMm;

    for (const block of blocks) {
      const canvas = await html2canvas(block, {
        scale: 2,
        backgroundColor: '#FFFDF8',
        useCORS: true,
        logging: false,
      });

      let drawWidthMm = contentWidthMm;
      let drawHeightMm = (canvas.height * drawWidthMm) / canvas.width;
      if (drawHeightMm > maxBlockHeightMm) {
        const shrink = maxBlockHeightMm / drawHeightMm;
        drawWidthMm *= shrink;
        drawHeightMm = maxBlockHeightMm;
      }

      if (cursorY > marginMm && cursorY + drawHeightMm > pageHeightMm - marginMm) {
        pdf.addPage();
        cursorY = marginMm;
      }

      const drawX = marginMm + (contentWidthMm - drawWidthMm) / 2;
      const imgData = canvas.toDataURL('image/jpeg', 0.94);
      pdf.addImage(imgData, 'JPEG', drawX, cursorY, drawWidthMm, drawHeightMm, undefined, 'FAST');
      cursorY += drawHeightMm + gapMm;
    }

    const pdfBlob = pdf.output('blob');
    if (!pdfBlob || pdfBlob.size < 1024) {
      throw new Error('Generated PDF file was empty (0 KB).');
    }

    const fileName = `${safeFileSlug(dishTitle)}-recipe-card.pdf`;
    const blobUrl = URL.createObjectURL(pdfBlob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);

    return { fileName, sizeBytes: pdfBlob.size };
  } finally {
    document.body.removeChild(host);
  }
}
