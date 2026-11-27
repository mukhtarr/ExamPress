import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  TabStopPosition,
  TabStopType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import { GeneratedPaperSet, GeneratedQuestionItem } from '../types/exam';
import { getTotalPaperMarks } from './generator';

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Question_Paper';
}

function toPdfSafeText(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u2260/g, '!=')
    .replace(/\u00B2/g, '^2')
    .replace(/\u00B3/g, '^3')
    .replace(/\u0398/g, 'Theta')
    .replace(/\u03B1/g, 'alpha')
    .replace(/\u0394/g, 'Delta')
    .replace(/\u03A9/g, 'Omega')
    .replace(/\u2022/g, '*');
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getCorrectAnswerDisplay(
  item: Pick<GeneratedQuestionItem, 'options' | 'correctAnswer'>
): string {
  if (!item.correctAnswer) return 'See marking rubric';
  if (item.options && item.options.length > 0) {
    const idx = item.options.findIndex(
      (opt) => opt.trim().toLowerCase() === item.correctAnswer!.trim().toLowerCase()
    );
    if (idx >= 0) {
      return `(${String.fromCharCode(97 + idx)}) ${item.options[idx]}`;
    }
  }
  return item.correctAnswer;
}

export async function buildDocxBlob(
  paperSet: GeneratedPaperSet,
  includeAnswerKey: boolean
): Promise<Blob> {
  const { templateSnapshot: tpl } = paperSet;
  const totalMarks = getTotalPaperMarks(paperSet);

  const children: (Paragraph | Table)[] = [];

  // Institution & Exam Header
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: tpl.institutionName.toUpperCase(),
          bold: true,
          size: 28,
          font: 'Georgia',
        }),
      ],
    })
  );

  if (tpl.departmentName.trim()) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: tpl.departmentName,
            size: 22,
            font: 'Georgia',
          }),
        ],
      })
    );
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: tpl.examTitle,
          bold: true,
          size: 24,
          font: 'Georgia',
        }),
      ],
    })
  );

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 140 },
      children: [
        new TextRun({
          text: `${tpl.courseCode ? `${tpl.courseCode} — ` : ''}${tpl.courseTitle}`,
          bold: true,
          size: 22,
          font: 'Georgia',
        }),
      ],
    })
  );

  // Metadata Table (Duration | Set Code | Max Marks)
  const metaCellBorders = {
    top: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
    bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
    left: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
    right: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
  };

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              borders: metaCellBorders,
              margins: { top: 80, bottom: 80, left: 120, right: 120 },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({ text: 'Time Allowed: ', bold: true, size: 20, font: 'Calibri' }),
                    new TextRun({ text: tpl.duration || '—', size: 20, font: 'Calibri' }),
                  ],
                }),
              ],
            }),
            new TableCell({
              borders: metaCellBorders,
              margins: { top: 80, bottom: 80, left: 120, right: 120 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({ text: 'Paper Code: ', bold: true, size: 20, font: 'Calibri' }),
                    new TextRun({ text: paperSet.setLabel, bold: true, size: 20, font: 'Calibri' }),
                  ],
                }),
              ],
            }),
            new TableCell({
              borders: metaCellBorders,
              margins: { top: 80, bottom: 80, left: 120, right: 120 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  children: [
                    new TextRun({ text: 'Maximum Marks: ', bold: true, size: 20, font: 'Calibri' }),
                    new TextRun({ text: String(totalMarks), bold: true, size: 20, font: 'Calibri' }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    })
  );

  if (tpl.showStudentFields) {
    children.push(
      new Paragraph({
        spacing: { before: 140, after: 100 },
        children: [
          new TextRun({
            text: `Roll No. / Candidate ID: _________________________     Name: _______________________________${tpl.examDate ? `     Date: ${tpl.examDate}` : ''}`,
            size: 20,
            font: 'Calibri',
          }),
        ],
      })
    );
  }

  // General Instructions
  if (tpl.instructions.length > 0) {
    children.push(
      new Paragraph({
        spacing: { before: 140, after: 60 },
        border: {
          bottom: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' },
        },
        children: [
          new TextRun({
            text: 'General Instructions:',
            bold: true,
            size: 21,
            font: 'Calibri',
          }),
        ],
      })
    );

    tpl.instructions.forEach((inst, idx) => {
      children.push(
        new Paragraph({
          spacing: { after: 40 },
          indent: { left: 240 },
          children: [
            new TextRun({
              text: `${idx + 1}. ${inst}`,
              size: 19,
              font: 'Calibri',
            }),
          ],
        })
      );
    });
  }

  // Sections & Questions
  for (const section of paperSet.sections) {
    const secMarks = section.items.reduce((acc, item) => acc + item.marks, 0);

    children.push(
      new Paragraph({
        spacing: { before: 240, after: 60 },
        tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX }],
        border: {
          bottom: { style: BorderStyle.SINGLE, size: 8, color: '334155' },
        },
        children: [
          new TextRun({
            text: section.title,
            bold: true,
            size: 23,
            font: 'Georgia',
          }),
          new TextRun({
            text: `\t[${secMarks} Marks]`,
            bold: true,
            size: 20,
            font: 'Calibri',
          }),
        ],
      })
    );

    if (section.instructions.trim()) {
      children.push(
        new Paragraph({
          spacing: { after: 100 },
          children: [
            new TextRun({
              text: section.instructions,
              italics: true,
              size: 19,
              color: '475569',
              font: 'Calibri',
            }),
          ],
        })
      );
    }

    for (const item of section.items) {
      const renderQuestionBlock = (
        prefix: string,
        qText: string,
        qMarks: number | null,
        qOptions?: string[]
      ) => {
        children.push(
          new Paragraph({
            spacing: { before: 100, after: 40 },
            tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX }],
            children: [
              new TextRun({
                text: `${prefix} `,
                bold: true,
                size: 21,
                font: 'Georgia',
              }),
              new TextRun({
                text: qText,
                size: 21,
                font: 'Georgia',
              }),
              ...(qMarks !== null
                ? [
                    new TextRun({
                      text: `\t[${qMarks}]`,
                      bold: true,
                      size: 19,
                      font: 'Calibri',
                    }),
                  ]
                : []),
            ],
          })
        );

        if (qOptions && qOptions.length > 0) {
          qOptions.forEach((opt, optIdx) => {
            const letter = String.fromCharCode(97 + optIdx);
            children.push(
              new Paragraph({
                spacing: { after: 30 },
                indent: { left: 480 },
                children: [
                  new TextRun({
                    text: `(${letter}) ${opt}`,
                    size: 20,
                    font: 'Georgia',
                  }),
                ],
              })
            );
          });
        }
      };

      if (item.alternativeQuestion) {
        renderQuestionBlock(`${item.questionNumberLabel} (a)`, item.text, item.marks, item.options);
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 40, after: 40 },
            children: [
              new TextRun({
                text: '— OR —',
                bold: true,
                size: 18,
                color: '475569',
                font: 'Calibri',
              }),
            ],
          })
        );
        renderQuestionBlock(
          `${item.questionNumberLabel} (b)`,
          item.alternativeQuestion.text,
          item.marks,
          item.alternativeQuestion.options
        );
      } else {
        renderQuestionBlock(`${item.questionNumberLabel}.`, item.text, item.marks, item.options);
      }
    }
  }

  // Optional Answer Key / Marking Scheme on new page
  if (includeAnswerKey) {
    children.push(
      new Paragraph({
        children: [new PageBreak()],
      })
    );

    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 140 },
        children: [
          new TextRun({
            text: `ANSWER KEY & MARKING SCHEME — ${paperSet.setLabel.toUpperCase()}`,
            bold: true,
            size: 24,
            font: 'Georgia',
          }),
        ],
      })
    );

    for (const section of paperSet.sections) {
      children.push(
        new Paragraph({
          spacing: { before: 140, after: 60 },
          children: [
            new TextRun({
              text: section.title,
              bold: true,
              size: 21,
              font: 'Georgia',
            }),
          ],
        })
      );

      for (const item of section.items) {
        const ansText = getCorrectAnswerDisplay(item);
        children.push(
          new Paragraph({
            spacing: { after: 40 },
            indent: { left: 240 },
            children: [
              new TextRun({
                text: `${item.questionNumberLabel}${item.alternativeQuestion ? ' (a)' : ''}: `,
                bold: true,
                size: 19,
                font: 'Calibri',
              }),
              new TextRun({
                text: ansText,
                size: 19,
                font: 'Calibri',
              }),
              ...(item.solutionNotes
                ? [
                    new TextRun({
                      text: ` — ${item.solutionNotes}`,
                      italics: true,
                      size: 18,
                      color: '475569',
                      font: 'Calibri',
                    }),
                  ]
                : []),
            ],
          })
        );

        if (item.alternativeQuestion) {
          const altAns = getCorrectAnswerDisplay(item.alternativeQuestion);
          children.push(
            new Paragraph({
              spacing: { after: 40 },
              indent: { left: 240 },
              children: [
                new TextRun({
                  text: `${item.questionNumberLabel} (b): `,
                  bold: true,
                  size: 19,
                  font: 'Calibri',
                }),
                new TextRun({
                  text: altAns,
                  size: 19,
                  font: 'Calibri',
                }),
              ],
            })
          );
        }
      }
    }
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 900, right: 900, bottom: 900, left: 900 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `${tpl.courseCode ? `${tpl.courseCode} · ` : ''}${paperSet.setLabel}`,
                    size: 17,
                    color: '64748B',
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: `${paperSet.setLabel} · Page `,
                    size: 17,
                    color: '64748B',
                    font: 'Calibri',
                  }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    size: 17,
                    color: '64748B',
                    font: 'Calibri',
                  }),
                  new TextRun({
                    text: ' of ',
                    size: 17,
                    color: '64748B',
                    font: 'Calibri',
                  }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    size: 17,
                    color: '64748B',
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Packer.toBlob(doc);
}

export function buildPdfBlob(paperSet: GeneratedPaperSet, includeAnswerKey: boolean): Blob {
  const { templateSnapshot: tpl } = paperSet;
  const totalMarks = getTotalPaperMarks(paperSet);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 18;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 18) {
      doc.addPage();
      y = 18;
    }
  };

  // Header
  doc.setFont('times', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(toPdfSafeText(tpl.institutionName.toUpperCase()), pageWidth / 2, y, { align: 'center' });
  y += 5.5;

  if (tpl.departmentName.trim()) {
    doc.setFont('times', 'normal');
    doc.setFontSize(10.5);
    doc.text(toPdfSafeText(tpl.departmentName), pageWidth / 2, y, { align: 'center' });
    y += 5;
  }

  doc.setFont('times', 'bold');
  doc.setFontSize(11.5);
  doc.text(toPdfSafeText(tpl.examTitle), pageWidth / 2, y, { align: 'center' });
  y += 5;

  doc.setFontSize(10.5);
  const courseHeader = `${tpl.courseCode ? `${tpl.courseCode} - ` : ''}${tpl.courseTitle}`;
  doc.text(toPdfSafeText(courseHeader), pageWidth / 2, y, { align: 'center' });
  y += 5;

  // Metadata Box
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.rect(margin, y, contentWidth, 8.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(toPdfSafeText(`Time: ${tpl.duration || '-'}`), margin + 3, y + 5.5);
  doc.text(toPdfSafeText(`Paper Code: ${paperSet.setLabel}`), pageWidth / 2, y + 5.5, {
    align: 'center',
  });
  doc.text(`Maximum Marks: ${totalMarks}`, pageWidth - margin - 3, y + 5.5, { align: 'right' });
  y += 12;

  if (tpl.showStudentFields) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const studentLine = `Roll No.: ______________________   Name: ___________________________${tpl.examDate ? `   Date: ${tpl.examDate}` : ''}`;
    doc.text(toPdfSafeText(studentLine), margin, y);
    y += 6;
  }

  // Instructions
  if (tpl.instructions.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('General Instructions:', margin, y);
    y += 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    tpl.instructions.forEach((inst, idx) => {
      const lines = doc.splitTextToSize(toPdfSafeText(`${idx + 1}. ${inst}`), contentWidth - 4);
      ensureSpace(lines.length * 4 + 2);
      doc.text(lines, margin + 3, y);
      y += lines.length * 4;
    });
    y += 2;
  }

  doc.setDrawColor(51, 65, 85);
  doc.setLineWidth(0.4);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  // Sections
  for (const section of paperSet.sections) {
    const secMarks = section.items.reduce((acc, item) => acc + item.marks, 0);
    ensureSpace(16);

    doc.setFont('times', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(15, 23, 42);
    doc.text(toPdfSafeText(section.title), margin, y);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(`[${secMarks} Marks]`, pageWidth - margin, y, { align: 'right' });
    y += 2;

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(margin, y, pageWidth - margin, y);
    y += 4.5;

    if (section.instructions.trim()) {
      doc.setFont('times', 'italic');
      doc.setFontSize(9.5);
      doc.setTextColor(71, 85, 105);
      const instLines = doc.splitTextToSize(toPdfSafeText(section.instructions), contentWidth);
      ensureSpace(instLines.length * 4.2 + 2);
      doc.text(instLines, margin, y);
      y += instLines.length * 4.2 + 2;
    }

    const renderPdfQuestion = (
      label: string,
      qText: string,
      qMarks: number,
      qOptions?: string[]
    ) => {
      doc.setFont('times', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);

      const fullPrompt = toPdfSafeText(`${label} ${qText}`);
      const textWidth = contentWidth - 16;
      const qLines = doc.splitTextToSize(fullPrompt, textWidth);
      const optHeight = qOptions && qOptions.length > 0 ? qOptions.length * 4.8 + 2 : 0;

      ensureSpace(qLines.length * 4.6 + optHeight + 4);

      doc.setFont('times', 'bold');
      const labelWidth = doc.getTextWidth(toPdfSafeText(`${label} `));
      doc.text(toPdfSafeText(`${label} `), margin, y);

      doc.setFont('times', 'normal');
      const firstLineClean = qLines[0].startsWith(toPdfSafeText(`${label} `))
        ? qLines[0].slice(toPdfSafeText(`${label} `).length)
        : qLines[0];
      doc.text(firstLineClean, margin + labelWidth, y);

      // Right-aligned marks
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(`[${qMarks}]`, pageWidth - margin, y, { align: 'right' });

      doc.setFont('times', 'normal');
      doc.setFontSize(10.5);
      for (let li = 1; li < qLines.length; li++) {
        y += 4.6;
        doc.text(qLines[li], margin + 5, y);
      }
      y += 5.2;

      if (qOptions && qOptions.length > 0) {
        doc.setFontSize(10);
        qOptions.forEach((opt, optIdx) => {
          const optLine = toPdfSafeText(`(${String.fromCharCode(97 + optIdx)}) ${opt}`);
          const wrappedOpt = doc.splitTextToSize(optLine, contentWidth - 14);
          ensureSpace(wrappedOpt.length * 4.3);
          doc.text(wrappedOpt, margin + 8, y);
          y += wrappedOpt.length * 4.3 + 0.5;
        });
        y += 1.5;
      }
    };

    for (const item of section.items) {
      if (item.alternativeQuestion) {
        renderPdfQuestion(`${item.questionNumberLabel} (a)`, item.text, item.marks, item.options);
        ensureSpace(6);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(71, 85, 105);
        doc.text('-- OR --', pageWidth / 2, y, { align: 'center' });
        y += 4.5;
        renderPdfQuestion(
          `${item.questionNumberLabel} (b)`,
          item.alternativeQuestion.text,
          item.marks,
          item.alternativeQuestion.options
        );
      } else {
        renderPdfQuestion(`${item.questionNumberLabel}.`, item.text, item.marks, item.options);
      }
      y += 1.5;
    }

    y += 3;
  }

  // Answer Key Page
  if (includeAnswerKey) {
    doc.addPage();
    y = 18;
    doc.setFont('times', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(
      toPdfSafeText(`ANSWER KEY & MARKING SCHEME - ${paperSet.setLabel.toUpperCase()}`),
      pageWidth / 2,
      y,
      { align: 'center' }
    );
    y += 8;

    for (const section of paperSet.sections) {
      ensureSpace(12);
      doc.setFont('times', 'bold');
      doc.setFontSize(11);
      doc.text(toPdfSafeText(section.title), margin, y);
      y += 5;

      for (const item of section.items) {
        const ans = getCorrectAnswerDisplay(item);
        const line = toPdfSafeText(
          `${item.questionNumberLabel}${item.alternativeQuestion ? ' (a)' : ''}: ${ans}${item.solutionNotes ? ` (${item.solutionNotes})` : ''}`
        );
        const wrapped = doc.splitTextToSize(line, contentWidth - 4);
        ensureSpace(wrapped.length * 4.4 + 2);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.2);
        doc.text(wrapped, margin + 2, y);
        y += wrapped.length * 4.4 + 1.5;

        if (item.alternativeQuestion) {
          const altAns = getCorrectAnswerDisplay(item.alternativeQuestion);
          const altLine = toPdfSafeText(`${item.questionNumberLabel} (b): ${altAns}`);
          const altWrapped = doc.splitTextToSize(altLine, contentWidth - 4);
          ensureSpace(altWrapped.length * 4.4 + 2);
          doc.text(altWrapped, margin + 2, y);
          y += altWrapped.length * 4.4 + 1.5;
        }
      }
      y += 3;
    }
  }

  // Add subtle footer with page numbers on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      toPdfSafeText(`${tpl.courseCode ? `${tpl.courseCode} · ` : ''}${paperSet.setLabel}`),
      margin,
      pageHeight - 9
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 9, { align: 'right' });
  }

  return doc.output('blob');
}

export async function exportSetToDocx(paperSet: GeneratedPaperSet, includeAnswerKey: boolean) {
  const blob = await buildDocxBlob(paperSet, includeAnswerKey);
  const base = sanitizeFilename(
    `${paperSet.templateSnapshot.courseCode || 'Exam'}_${paperSet.setLabel}`
  );
  triggerBlobDownload(blob, `${base}.docx`);
}

export function exportSetToPdf(paperSet: GeneratedPaperSet, includeAnswerKey: boolean) {
  const blob = buildPdfBlob(paperSet, includeAnswerKey);
  const base = sanitizeFilename(
    `${paperSet.templateSnapshot.courseCode || 'Exam'}_${paperSet.setLabel}`
  );
  triggerBlobDownload(blob, `${base}.pdf`);
}

export async function exportAllSetsAsZip(
  sets: GeneratedPaperSet[],
  format: 'pdf' | 'docx',
  includeAnswerKey: boolean
) {
  const zip = new JSZip();
  for (const paperSet of sets) {
    const base = sanitizeFilename(
      `${paperSet.templateSnapshot.courseCode || 'Exam'}_${paperSet.setLabel}`
    );
    if (format === 'docx') {
      const blob = await buildDocxBlob(paperSet, includeAnswerKey);
      zip.file(`${base}.docx`, blob);
    } else {
      const blob = buildPdfBlob(paperSet, includeAnswerKey);
      zip.file(`${base}.pdf`, blob);
    }
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const course = sanitizeFilename(sets[0]?.templateSnapshot.courseCode || 'Question_Papers');
  triggerBlobDownload(zipBlob, `${course}_All_Sets_${format.toUpperCase()}.zip`);
}
