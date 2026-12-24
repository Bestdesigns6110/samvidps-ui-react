import React, { useMemo, useState } from 'react';
import { Download, Eye, FileText } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { useToast } from '../../context/ToastContext';
import { LIBRARY_CATEGORIES } from '../../utils/constants';
import { formatDate } from '../../utils/formatters';
import { SearchBar } from '../../components/Tables/SearchBar';
import { StatusBadge } from '../../components/Common/StatusBadge';
import { EmptyState } from '../../components/Common/EmptyState';
import { Modal } from '../../components/Modals/Modal';
import './Library.css';

export function Library() {
  const { libraryDocs } = useData();
  const { toast } = useToast();

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [previewDoc, setPreviewDoc] = useState(null);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return libraryDocs.filter((doc) => {
      const matchesCat = category === 'All' || doc.category === category;
      const matchesSearch =
        !q ||
        doc.title.toLowerCase().includes(q) ||
        doc.description.toLowerCase().includes(q) ||
        doc.fileName.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [libraryDocs, search, category]);

  const handleDownload = (doc) => {
    const content = `${doc.title}\nCategory: ${doc.category}\nAuthor: ${doc.author}\nUpdated: ${doc.updatedDate}\n\n${doc.samplePreview}\n\n(SamvidTrax Sample Document Library Export)`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = doc.fileName.replace(/\.pdf$/i, '-sample.txt');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Downloaded sample copy of "${doc.title}".`);
  };

  return (
    <div className="flex-col gap-5 animate-fade">
      <div className="page-header">
        <div className="page-header-left">
          <div className="page-title-row">
            <h1 className="page-title">Document Library</h1>
            <StatusBadge status="Sample Feature" tone="info" showDot={false} />
          </div>
          <p className="page-subtitle">
            Browse company handbooks, engineering specifications, onboarding guides, and operational
            SOPs with inline preview and sample downloads.
          </p>
        </div>
      </div>

      {/* Filters & Category Pills */}
      <div className="panel panel-padded flex-col gap-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search documents, specs, filenames..."
          />
          <span className="text-muted" style={{ fontSize: 12 }}>
            {filteredDocs.length} document(s)
          </span>
        </div>

        <div className="tab-bar">
          {['All', ...LIBRARY_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              className={`tab-btn ${category === cat ? 'active' : ''}`}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Document Grid */}
      {filteredDocs.length === 0 ? (
        <div className="panel panel-padded">
          <EmptyState
            icon={FileText}
            title="No documents found"
            description="Try a different search keyword or select another category."
          />
        </div>
      ) : (
        <div className="library-grid">
          {filteredDocs.map((doc) => (
            <div key={doc.id} className="doc-card">
              <div className="doc-card-head">
                <span className="doc-icon-box">
                  <FileText size={20} />
                </span>
                <StatusBadge status={doc.category} tone="neutral" showDot={false} />
              </div>

              <h3 className="doc-title">{doc.title}</h3>
              <p className="doc-desc">{doc.description}</p>

              <div className="doc-meta-row">
                <span>
                  {doc.pages} pages • {doc.fileSize}
                </span>
                <span>{formatDate(doc.updatedDate)}</span>
              </div>

              <div className="doc-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm flex-1"
                  onClick={() => setPreviewDoc(doc)}
                >
                  <Eye size={14} />
                  Preview PDF
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm flex-1"
                  onClick={() => handleDownload(doc)}
                >
                  <Download size={14} />
                  Download
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* PDF Preview Modal */}
      <Modal
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title || ''}
        subtitle={
          previewDoc
            ? `${previewDoc.fileName} • ${previewDoc.author} • ${previewDoc.pages} pages`
            : ''
        }
        size="lg"
        footer={
          <>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => previewDoc && handleDownload(previewDoc)}
            >
              <Download size={15} />
              Download Sample
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setPreviewDoc(null)}>
              Close Preview
            </button>
          </>
        }
      >
        {previewDoc && (
          <div className="flex-col gap-3">
            <div className="info-banner">
              <span>
                Static sample PDF preview rendered inside the browser. Full binary PDF files are
                not attached in this frontend-only build.
              </span>
            </div>
            <div className="pdf-preview-sheet">{previewDoc.samplePreview}</div>
          </div>
        )}
      </Modal>
    </div>
  );
}
