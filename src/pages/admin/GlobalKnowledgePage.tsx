import React, { useCallback, useEffect, useState } from "react";
import { DashboardLayout, PageHeader } from "@/components/layout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Trash2, Plus, FileText, Loader2, Folder, FolderPlus, Edit2 } from "lucide-react";
import { useGlobalKnowledge, type GlobalDocMeta } from "@/hooks/useGlobalKnowledge";
import { toast } from "sonner";

const GlobalKnowledgePage = () => {
  const [folders, setFolders] = useState<string[]>([]);
  const [activeFolder, setActiveFolder] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState("");
  
  const [filesToUpload, setFilesToUpload] = useState<File[]>([]);
  const [globalDocs, setGlobalDocs] = useState<GlobalDocMeta[]>([]);
  
  const [loadingFolders, setLoadingFolders] = useState(true);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  
  // Modal States
  const [folderToDelete, setFolderToDelete] = useState<string | null>(null);
  const [folderToRename, setFolderToRename] = useState<string | null>(null);
  const [renameInput, setRenameInput] = useState("");
  const [isProcessingFolder, setIsProcessingFolder] = useState(false);

  const { fetchFolders, createFolder, fetchGlobalDocs, uploadGlobalDocs, deleteGlobalDoc, renameFolder, deleteFolder } = useGlobalKnowledge();

  const loadFolders = useCallback(async () => {
    setLoadingFolders(true);
    try {
      const fetchedFolders = await fetchFolders();
      setFolders(fetchedFolders);
      if (fetchedFolders.length > 0 && !activeFolder) {
        setActiveFolder(fetchedFolders[0]);
      }
    } catch (e) {
      toast.error("Failed to load folders.");
    } finally {
      setLoadingFolders(false);
    }
  }, [fetchFolders, activeFolder]);

  useEffect(() => { loadFolders(); }, [loadFolders]);

  const loadDocs = useCallback(async () => {
    if (!activeFolder) return;
    setLoadingDocs(true);
    try {
      const docs = await fetchGlobalDocs(activeFolder);
      setGlobalDocs(docs);
    } catch (e) {
      toast.error(`Failed to load documents for ${activeFolder}.`);
    } finally {
      setLoadingDocs(false);
    }
  }, [activeFolder, fetchGlobalDocs]);

  useEffect(() => { loadDocs(); }, [loadDocs]);

  // Actions
  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    setIsCreatingFolder(true);
    try {
      const safeName = await createFolder(newFolderName);
      toast.success("Folder created!");
      setNewFolderName("");
      await loadFolders();
      setActiveFolder(safeName);
    } catch (e) {
      toast.error("Failed to create folder");
    } finally {
      setIsCreatingFolder(false);
    }
  };

  const handleUpload = async () => {
    if (!filesToUpload.length || !activeFolder) return;
    setIsUploading(true);
    try {
      await uploadGlobalDocs(activeFolder, filesToUpload);
      toast.success(`Documents ingested into ${activeFolder}`);
      setFilesToUpload([]);
      loadDocs();
    } catch (e) {
      toast.error("Upload failed");
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteDoc = async (doc: GlobalDocMeta) => {
    if (!activeFolder || !confirm(`Delete "${doc.name}" from ${activeFolder}?`)) return;
    try {
      await deleteGlobalDoc(activeFolder, doc.name);
      toast.success("Document deleted successfully");
      loadDocs();
    } catch (e) {
      toast.error("Failed to delete document");
    }
  };

  // Folder Actions
  const handleRenameFolder = async () => {
    if (!folderToRename || !renameInput.trim()) return;
    setIsProcessingFolder(true);
    try {
      const newName = await renameFolder(folderToRename, renameInput);
      toast.success("Folder renamed successfully");
      setFolderToRename(null);
      await loadFolders();
      setActiveFolder(newName);
    } catch (e: any) {
      toast.error(e.message || "Failed to rename folder");
    } finally {
      setIsProcessingFolder(false);
    }
  };

  const handleDeleteFolder = async () => {
    if (!folderToDelete) return;
    setIsProcessingFolder(true);
    try {
      await deleteFolder(folderToDelete);
      toast.success("Folder and all its contents deleted.");
      setFolderToDelete(null);
      if (activeFolder === folderToDelete) setActiveFolder(null);
      await loadFolders();
    } catch (e: any) {
      toast.error(e.message || "Failed to delete folder");
    } finally {
      setIsProcessingFolder(false);
    }
  };

  const formatDate = (dateString: string) => new Date(dateString).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const getDisplayName = (storageName: string) => {
    const firstUnderscore = storageName.indexOf("_");
    return firstUnderscore !== -1 ? storageName.substring(firstUnderscore + 1) : storageName;
  };

  return (
    <DashboardLayout role="admin">
      <PageHeader title="Global Knowledge Base" description="Organize and manage organization-wide guidelines for AI retrieval" />

      {/* Delete Folder Warning Modal */}
      {folderToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white p-6 rounded-lg shadow-lg w-full max-w-md">
            <h3 className="text-lg font-bold text-red-600 mb-2">Delete Folder?</h3>
            <p className="text-sm text-gray-600 mb-6">
              Are you sure you want to delete the folder <strong>"{folderToDelete}"</strong>? 
              This will permanently delete all PDFs inside this folder and wipe their memory from the AI. This action cannot be undone.
            </p>
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => setFolderToDelete(null)} disabled={isProcessingFolder}>Cancel</Button>
              <Button variant="destructive" onClick={handleDeleteFolder} disabled={isProcessingFolder}>
                {isProcessingFolder ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Trash2 className="h-4 w-4 mr-2" />}
                Yes, Delete Everything
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Folder Modal */}
      {folderToRename && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white p-6 rounded-lg shadow-lg w-full max-w-md">
            <h3 className="text-lg font-bold text-charcoal mb-4">Rename Folder</h3>
            <Input 
              value={renameInput} 
              onChange={(e) => setRenameInput(e.target.value)} 
              placeholder="New folder name..."
              className="mb-6"
            />
            <div className="flex justify-end gap-3">
              <Button variant="outline" onClick={() => setFolderToRename(null)} disabled={isProcessingFolder}>Cancel</Button>
              <Button onClick={handleRenameFolder} disabled={isProcessingFolder || !renameInput.trim()}>
                {isProcessingFolder ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Save Name
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col md:flex-row gap-6">
        {/* Left Sidebar */}
        <div className="w-full md:w-1/3 space-y-4">
          <Card className="border-border">
            <CardContent className="p-4 space-y-4">
              <h3 className="font-semibold text-charcoal">Knowledge Categories</h3>
              <div className="flex gap-2">
                <Input placeholder="New folder name..." value={newFolderName} onChange={(e) => setNewFolderName(e.target.value)} className="text-sm" />
                <Button onClick={handleCreateFolder} disabled={isCreatingFolder || !newFolderName.trim()} size="icon">
                  {isCreatingFolder ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderPlus className="h-4 w-4" />}
                </Button>
              </div>

              <div className="space-y-1 pt-2">
                {loadingFolders ? (
                  <div className="flex justify-center p-4"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div>
                ) : folders.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">No folders created yet.</p>
                ) : (
                  folders.map((folder) => (
                    <div 
                      key={folder}
                      onClick={() => setActiveFolder(folder)}
                      className={`group w-full flex items-center justify-between px-3 py-2 rounded-md text-sm cursor-pointer transition-colors ${
                        activeFolder === folder ? "bg-primary text-primary-foreground font-medium" : "text-muted-foreground hover:bg-muted/50"
                      }`}
                    >
                      <div className="flex items-center gap-2 overflow-hidden">
                        <Folder className="h-4 w-4 flex-shrink-0" />
                        <span className="truncate">{folder}</span>
                      </div>
                      
                      {/* Hover Actions */}
                      <div className={`flex items-center gap-1 ${activeFolder === folder ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} transition-opacity`}>
                        <button 
                          onClick={(e) => { e.stopPropagation(); setFolderToRename(folder); setRenameInput(folder); }}
                          className={`p-1.5 rounded hover:bg-black/10 ${activeFolder === folder ? 'text-white' : 'text-gray-500 hover:text-gray-700'}`}
                        >
                          <Edit2 className="h-3 w-3" />
                        </button>
                        <button 
                          onClick={(e) => { e.stopPropagation(); setFolderToDelete(folder); }}
                          className={`p-1.5 rounded hover:bg-black/10 ${activeFolder === folder ? 'text-white' : 'text-red-500 hover:text-red-700'}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Area (Documents) */}
        <div className="w-full md:w-2/3 space-y-4">
          {!activeFolder ? (
            <Card className="border-border border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-16 text-center">
                <Folder className="h-12 w-12 text-muted-foreground mb-4 opacity-50" />
                <h3 className="text-lg font-medium text-charcoal">No Folder Selected</h3>
                <p className="text-sm text-muted-foreground mt-1">Select or create a folder on the left to manage documents.</p>
              </CardContent>
            </Card>
          ) : (
            <>
              <Card className="border-border bg-muted/20">
                <CardContent className="p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <input type="file" multiple accept=".pdf" className="flex-1 text-sm text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20" onChange={(e) => setFilesToUpload(e.target.files ? Array.from(e.target.files) : [])} />
                  <Button onClick={handleUpload} disabled={isUploading || filesToUpload.length === 0}>
                    {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />} Upload to '{activeFolder}'
                  </Button>
                </CardContent>
              </Card>

              <Card className="border-border">
                <CardContent className="p-0">
                  {loadingDocs ? (
                    <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
                  ) : globalDocs.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-center">
                      <FileText className="h-12 w-12 text-muted-foreground mb-4 opacity-50" />
                      <h3 className="text-lg font-medium text-charcoal">Folder is empty</h3>
                      <p className="text-sm text-muted-foreground mt-1">Upload a PDF to add knowledge to this category.</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="border-border hover:bg-transparent">
                            <TableHead className="text-muted-foreground">Document Name</TableHead>
                            <TableHead className="text-muted-foreground">Date Uploaded</TableHead>
                            <TableHead className="text-muted-foreground text-right">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {globalDocs.map((doc) => (
                            <TableRow key={doc.id} className="border-border">
                              <TableCell className="font-medium text-charcoal">{getDisplayName(doc.name)}</TableCell>
                              <TableCell className="text-muted-foreground">{formatDate(doc.created_at)}</TableCell>
                              <TableCell className="text-right">
                                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10" onClick={() => handleDeleteDoc(doc)}>
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default GlobalKnowledgePage;