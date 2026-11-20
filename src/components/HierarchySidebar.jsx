import React, { useState } from 'react';
import { 
  Folder, ChevronRight, ChevronDown, Layers, Inbox, 
  HelpCircle, Star, Sparkles, Building2, Briefcase, Cpu, Users,
  FolderPlus, Trash2
} from 'lucide-react';

export default function HierarchySidebar({
  hierarchyTree,
  selectedHierarchyId,
  onSelectHierarchy,
  totalEmailsCount,
  unreadCount,
  onDropEmailOnNode,
  userFolders = [],
  onCreateFolder,
  onDeleteFolder,
  selectedFolder,
  onSelectFolder
}) {
  const [expandedNodes, setExpandedNodes] = useState({});
  const [newFolderName, setNewFolderName] = useState('');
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

  const handleDrop = (e, nodeId) => {
    e.preventDefault();
    const emailId = e.dataTransfer.getData('text/plain');
    if (emailId && onDropEmailOnNode) {
      onDropEmailOnNode(parseInt(emailId), nodeId);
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
          onDrop={(e) => handleDrop(e, node.id)}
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
      onCreateFolder(newFolderName.trim());
      setNewFolderName('');
      setShowNewFolderInput(false);
    }
  };

  return (
    <aside className="sidebar">
      {/* Filtre Rapide Generale */}
      <div className="sidebar-header">
        <h3>Navigare & Filtre</h3>
      </div>
      <div className="tree-list" style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>
        <div
          className={`tree-item ${selectedHierarchyId === '' && !selectedFolder ? 'active' : ''}`}
          onClick={() => {
            if (onSelectFolder) onSelectFolder('');
            onSelectHierarchy('');
          }}
        >
          <Inbox size={16} style={{ marginRight: '8px', color: '#60a5fa' }} />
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

      {/* Dosare Personale */}
      <div className="sidebar-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3>Dosare Personale</h3>
        <button
          type="button"
          onClick={() => setShowNewFolderInput(!showNewFolderInput)}
          style={{ background: 'none', border: 'none', color: '#60a5fa', cursor: 'pointer', padding: '2px', display: 'flex' }}
          title="Creează dosar nou"
        >
          <FolderPlus size={15} />
        </button>
      </div>

      {showNewFolderInput && (
        <form onSubmit={handleCreateFolderSubmit} style={{ padding: '0 10px 8px 10px', display: 'flex', gap: '4px' }}>
          <input
            type="text"
            required
            autoFocus
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Nume dosar..."
            style={{ flex: 1, padding: '4px 8px', fontSize: '0.785rem' }}
          />
          <button type="submit" className="btn btn-primary btn-sm" style={{ padding: '4px 8px', fontSize: '0.75rem' }}>
            +
          </button>
        </form>
      )}

      <div className="tree-list" style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>
        {userFolders && userFolders.map(f => (
          <div
            key={f.id}
            className={`tree-item ${selectedFolder === f.name ? 'active' : ''}`}
            onClick={() => {
              if (onSelectHierarchy) onSelectHierarchy('');
              if (onSelectFolder) onSelectFolder(f.name);
            }}
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
              <Folder size={15} style={{ color: f.color || '#3b82f6', flexShrink: 0 }} />
              <span className="tree-node-title">{f.name}</span>
            </div>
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
        ))}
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
