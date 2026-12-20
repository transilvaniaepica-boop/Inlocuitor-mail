import React, { useState } from 'react';
import { 
  Folder, ChevronRight, ChevronDown, Inbox, 
  HelpCircle, Star, Send, FileEdit, Trash2,
  FolderPlus, Filter, Mail, ShieldAlert
} from 'lucide-react';

export default function HierarchySidebar({
  hierarchyTree,
  selectedHierarchyId,
  onSelectHierarchy,
  totalEmailsCount,
  onDropEmailOnNode,
  onDropEmailOnFolder,
  userFolders = [],
  folderCounts = {},
  onCreateFolder,
  onDeleteFolder,
  onOpenFolderRules,
  selectedFolder,
  onSelectFolder
}) {
  const [expandedNodes, setExpandedNodes] = useState({});
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState('#3b82f6');
  const [showNewFolderInput, setShowNewFolderInput] = useState(false);

  const toggleExpand = (nodeId, e) => {
    e.stopPropagation();
    setExpandedNodes(prev => ({
      ...prev,
      [nodeId]: !prev[nodeId]
    }));
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDropOnNode = (e, nodeId) => {
    e.preventDefault();
    const emailId = e.dataTransfer.getData('text/plain');
    if (emailId && onDropEmailOnNode) {
      onDropEmailOnNode(parseInt(emailId), nodeId);
    }
  };

  const handleDropOnFolder = (e, folderName) => {
    e.preventDefault();
    const emailId = e.dataTransfer.getData('text/plain');
    if (emailId && onDropEmailOnFolder) {
      onDropEmailOnFolder(parseInt(emailId), folderName);
    }
  };

  // Randare recursiva a arborelui ierarhic cu nivele nelimitate
  const renderTreeNodes = (nodes, depth = 1) => {
    if (!nodes || nodes.length === 0) return null;

    return nodes.map(node => {
      const hasChildren = node.children && node.children.length > 0;
      const isExpanded = expandedNodes[node.id] !== false; // implicit desfacut
      const isSelected = selectedHierarchyId === String(node.id);

      return (
        <div 
          key={node.id} 
          style={{ display: 'flex', flexDirection: 'column' }}
          onDragOver={handleDragOver}
          onDrop={(e) => handleDropOnNode(e, node.id)}
        >
          <div
            className={`tree-item ${isSelected ? 'active' : ''}`}
            style={{ paddingLeft: `${10 + (depth - 1) * 16}px` }}
            onClick={() => {
              if (onSelectFolder) onSelectFolder('');
              onSelectHierarchy(String(node.id));
            }}
          >
            {hasChildren ? (
              <span
                onClick={(e) => toggleExpand(node.id, e)}
                style={{ cursor: 'pointer', marginRight: '4px', display: 'flex', alignItems: 'center' }}
              >
                {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </span>
            ) : (
              <span style={{ width: '18px' }} />
            )}

            <span
              className="level-badge"
              style={{
                backgroundColor: `${node.color || '#3b82f6'}25`,
                color: node.color || '#93c5fd',
                border: `1px solid ${node.color || '#3b82f6'}50`
              }}
            >
              Nv.{node.level_depth}
            </span>

            <span className="tree-node-title" title={`${node.name} (${node.code || ''}) - Trageți un email aici pentru asignare rapidă`}>
              {node.name}
            </span>

            {node.total_emails > 0 && (
              <span className="tree-count-badge">
                {node.total_emails}
              </span>
            )}
          </div>

          {hasChildren && isExpanded && (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {renderTreeNodes(node.children, depth + 1)}
            </div>
          )}
        </div>
      );
    });
  };

  const handleCreateFolderSubmit = (e) => {
    e.preventDefault();
    if (newFolderName.trim() && onCreateFolder) {
      onCreateFolder(newFolderName.trim(), newFolderColor);
      setNewFolderName('');
      setShowNewFolderInput(false);
    }
  };

  const customCounts = (folderCounts && folderCounts.custom) || {};

  return (
    <aside className="sidebar">
      {/* Dosare Standard Sistem */}
      <div className="sidebar-header">
        <h3>Dosare Mail</h3>
      </div>
      <div className="tree-list" style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>
        <div
          className={`tree-item ${selectedFolder === 'INBOX' ? 'active' : ''}`}
          onDragOver={handleDragOver}
          onDrop={(e) => handleDropOnFolder(e, 'INBOX')}
          onClick={() => {
            if (onSelectHierarchy) onSelectHierarchy('');
            if (onSelectFolder) onSelectFolder('INBOX');
          }}
        >
          <Inbox size={16} style={{ marginRight: '8px', color: '#60a5fa' }} />
          <span className="tree-node-title">Primite (Inbox)</span>
          {folderCounts.INBOX > 0 && <span className="tree-count-badge">{folderCounts.INBOX}</span>}
        </div>

        <div
          className={`tree-item ${selectedFolder === 'SENT' ? 'active' : ''}`}
          onClick={() => {
            if (onSelectHierarchy) onSelectHierarchy('');
            if (onSelectFolder) onSelectFolder('SENT');
          }}
        >
          <Send size={15} style={{ marginRight: '8px', color: '#34d399' }} />
          <span className="tree-node-title">Mesaje Trimise</span>
          {folderCounts.SENT > 0 && <span className="tree-count-badge">{folderCounts.SENT}</span>}
        </div>

        <div
          className={`tree-item ${selectedFolder === 'DRAFTS' ? 'active' : ''}`}
          onClick={() => {
            if (onSelectHierarchy) onSelectHierarchy('');
            if (onSelectFolder) onSelectFolder('DRAFTS');
          }}
        >
          <FileEdit size={15} style={{ marginRight: '8px', color: '#fbbf24' }} />
          <span className="tree-node-title">Ciorne</span>
          {folderCounts.DRAFTS > 0 && <span className="tree-count-badge">{folderCounts.DRAFTS}</span>}
        </div>

        <div
          className={`tree-item ${selectedFolder === 'TRASH' ? 'active' : ''}`}
          onDragOver={handleDragOver}
          onDrop={(e) => handleDropOnFolder(e, 'TRASH')}
          onClick={() => {
            if (onSelectHierarchy) onSelectHierarchy('');
            if (onSelectFolder) onSelectFolder('TRASH');
          }}
        >
          <Trash2 size={15} style={{ marginRight: '8px', color: '#f87171' }} />
          <span className="tree-node-title">Mesaje Șterse</span>
          {folderCounts.TRASH > 0 && <span className="tree-count-badge">{folderCounts.TRASH}</span>}
        </div>

        <div
          className={`tree-item ${selectedFolder === 'SPAM' ? 'active' : ''}`}
          onDragOver={handleDragOver}
          onDrop={(e) => handleDropOnFolder(e, 'SPAM')}
          onClick={() => {
            if (onSelectHierarchy) onSelectHierarchy('');
            if (onSelectFolder) onSelectFolder('SPAM');
          }}
        >
          <ShieldAlert size={15} style={{ marginRight: '8px', color: '#f97316' }} />
          <span className="tree-node-title">Spam</span>
          {folderCounts.SPAM > 0 && <span className="tree-count-badge">{folderCounts.SPAM}</span>}
        </div>
      </div>

      {/* Filtre Rapide Generale */}
      <div className="sidebar-header">
        <h3>Navigare &amp; Filtre</h3>
      </div>
      <div className="tree-list" style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>
        <div
          className={`tree-item ${selectedHierarchyId === '' && !selectedFolder ? 'active' : ''}`}
          onClick={() => {
            if (onSelectFolder) onSelectFolder('');
            onSelectHierarchy('');
          }}
        >
          <Mail size={16} style={{ marginRight: '8px', color: '#818cf8' }} />
          <span className="tree-node-title">Toate E-mailurile</span>
          <span className="tree-count-badge">{totalEmailsCount}</span>
        </div>

        <div
          className={`tree-item ${selectedHierarchyId === 'unassigned' && !selectedFolder ? 'active' : ''}`}
          onClick={() => {
            if (onSelectFolder) onSelectFolder('');
            onSelectHierarchy('unassigned');
          }}
        >
          <HelpCircle size={16} style={{ marginRight: '8px', color: '#f59e0b' }} />
          <span className="tree-node-title">Neclasificate în Ierarhie</span>
        </div>

        <div
          className={`tree-item ${selectedHierarchyId === 'flagged' && !selectedFolder ? 'active' : ''}`}
          onClick={() => {
            if (onSelectFolder) onSelectFolder('');
            onSelectHierarchy('flagged');
          }}
        >
          <Star size={16} style={{ marginRight: '8px', color: '#ec4899' }} />
          <span className="tree-node-title">Mesaje Importante / Marcate</span>
        </div>
      </div>

      {/* Dosare Personale + Reguli Automate */}
      <div className="sidebar-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
        <h3>Dosare Personale</h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          {onOpenFolderRules && (
            <button
              type="button"
              onClick={() => onOpenFolderRules('')}
              style={{ background: 'rgba(59, 130, 246, 0.12)', border: '1px solid rgba(59, 130, 246, 0.3)', borderRadius: '4px', color: '#93c5fd', cursor: 'pointer', padding: '3px 6px', fontSize: '0.68rem', display: 'flex', alignItems: 'center', gap: '3px' }}
              title="Setează ce adrese de mail intră automat în anumite dosare"
            >
              <Filter size={11} />
              <span>Reguli</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowNewFolderInput(!showNewFolderInput)}
            style={{ background: 'rgba(16, 185, 129, 0.15)', border: '1px solid rgba(16, 185, 129, 0.35)', borderRadius: '4px', color: '#86efac', cursor: 'pointer', padding: '3px 6px', fontSize: '0.68rem', display: 'flex', alignItems: 'center', gap: '3px' }}
            title="Adaugă un dosar personal nou"
          >
            <FolderPlus size={12} />
            <span>+ Dosar</span>
          </button>
        </div>
      </div>

      {showNewFolderInput && (
        <form onSubmit={handleCreateFolderSubmit} style={{ padding: '0 10px 8px 10px', display: 'flex', gap: '4px', alignItems: 'center' }}>
          <input
            type="color"
            value={newFolderColor}
            onChange={(e) => setNewFolderColor(e.target.value)}
            style={{ width: '26px', height: '26px', padding: '1px', borderRadius: '4px', cursor: 'pointer' }}
            title="Culoare dosar"
          />
          <input
            type="text"
            required
            autoFocus
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Nume dosar nou..."
            style={{ flex: 1, padding: '4px 8px', fontSize: '0.785rem' }}
          />
          <button type="submit" className="btn btn-primary btn-sm" style={{ padding: '4px 8px', fontSize: '0.75rem' }}>
            +
          </button>
        </form>
      )}

      <div className="tree-list" style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>
        {(!userFolders || userFolders.length === 0) ? (
          <div style={{ padding: '6px 12px', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
            Apăsați „+ Dosar” pentru a crea un dosar propriu.
          </div>
        ) : (
          userFolders.map(f => (
            <div
              key={f.id}
              className={`tree-item ${selectedFolder === f.name ? 'active' : ''}`}
              onDragOver={handleDragOver}
              onDrop={(e) => handleDropOnFolder(e, f.name)}
              onClick={() => {
                if (onSelectHierarchy) onSelectHierarchy('');
                if (onSelectFolder) onSelectFolder(f.name);
              }}
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              title={`Trageți un e-mail aici pentru mutare în "${f.name}"`}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                <Folder size={15} style={{ color: f.color || '#3b82f6', flexShrink: 0 }} />
                <span className="tree-node-title">{f.name}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                {customCounts[f.name] > 0 && (
                  <span className="tree-count-badge">{customCounts[f.name]}</span>
                )}
                {onOpenFolderRules && (
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenFolderRules(f.name);
                    }}
                    style={{ cursor: 'pointer', color: '#93c5fd', padding: '2px' }}
                    title={`Setează reguli adrese → ${f.name}`}
                  >
                    <Filter size={12} />
                  </span>
                )}
                {onDeleteFolder && (
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteFolder(f);
                    }}
                    style={{ cursor: 'pointer', color: 'var(--text-muted)', padding: '2px' }}
                    title="Șterge dosar"
                  >
                    <Trash2 size={12} />
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Structura Ierarhica Arbore */}
      <div className="sidebar-header">
        <h3>Structuri Ierarhice (Nivele)</h3>
      </div>
      <div className="tree-list">
        {hierarchyTree && hierarchyTree.length > 0 ? (
          renderTreeNodes(hierarchyTree, 1)
        ) : (
          <div style={{ padding: '16px', fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>
            Nicio structură definită. Puteți defini structuri pe oricâte nivele din Panoul de Administrare.
          </div>
        )}
      </div>
    </aside>
  );
}
