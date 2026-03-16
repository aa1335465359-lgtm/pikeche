/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { UploadCloud, ZoomIn, ZoomOut, X, Image as ImageIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

type ImageItem = {
  id: string;
  file: File;
  url: string;
};

type FolderNode = {
  id: string;
  name: string;
  images: ImageItem[];
  x: number;
  y: number;
};

const processEntries = async (items: DataTransferItemList) => {
  const allFiles: {file: File, folderName: string}[] = [];
  
  // Extract entries synchronously to prevent DataTransferItemList from clearing
  const entries: any[] = [];
  for (let i = 0; i < items.length; i++) {
    const entry = items[i].webkitGetAsEntry();
    if (entry) {
      entries.push(entry);
    }
  }
  
  const traverse = async (entry: any) => {
    if (entry.isFile) {
      return new Promise<void>((resolve) => {
        entry.file((file: File) => {
          if (file.type.startsWith('image/')) {
            const pathParts = entry.fullPath.split('/').filter(Boolean);
            let folderName = 'Loose Images';
            if (pathParts.length >= 2) {
              folderName = pathParts[0];
            }
            allFiles.push({ file, folderName });
          }
          resolve();
        });
      });
    } else if (entry.isDirectory) {
      const dirReader = entry.createReader();
      const dirEntries: any[] = [];
      
      const readAll = async () => {
        return new Promise<void>((resolve) => {
          const read = () => {
            dirReader.readEntries(async (newEntries: any[]) => {
              if (newEntries.length === 0) {
                resolve();
              } else {
                dirEntries.push(...newEntries);
                read();
              }
            });
          };
          read();
        });
      };
      await readAll();
      
      for (const e of dirEntries) {
        await traverse(e);
      }
    }
  };

  for (const entry of entries) {
    await traverse(entry);
  }
  
  return allFiles;
};

const FolderBubble = React.memo(({ 
  folder, 
  scaleRef,
  onImageClick,
  updateFolderName
}: { 
  folder: FolderNode; 
  scaleRef: React.MutableRefObject<number>;
  onImageClick: (url: string) => void;
  updateFolderName: (id: string, name: string) => void;
}) => {
  const pos = useRef({ x: folder.x, y: folder.y });
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const lastPos = useRef({ x: 0, y: 0 });

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setIsDragging(true);
    lastPos.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    e.stopPropagation();
    const scale = scaleRef.current;
    const dx = (e.clientX - lastPos.current.x) / scale;
    const dy = (e.clientY - lastPos.current.y) / scale;
    pos.current.x += dx;
    pos.current.y += dy;
    if (bubbleRef.current) {
      bubbleRef.current.style.transform = `translate(${pos.current.x}px, ${pos.current.y}px)`;
    }
    lastPos.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!isDragging) return;
    e.stopPropagation();
    setIsDragging(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  return (
    <div
      ref={bubbleRef}
      className="bubble-container absolute top-0 left-0 flex flex-col bg-white border border-stone-200 shadow-[0_8px_30px_rgb(0,0,0,0.06)] rounded-[2rem] overflow-hidden transition-shadow hover:shadow-[0_8px_40px_rgb(0,0,0,0.1)] will-change-transform"
      style={{
        transform: `translate(${pos.current.x}px, ${pos.current.y}px)`,
        width: 480,
        maxHeight: 600,
      }}
    >
      {/* Header */}
      <div 
        className="px-6 py-5 border-b border-stone-100 flex items-center gap-4 cursor-grab active:cursor-grabbing bg-stone-50/80 shrink-0"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center shrink-0">
          <ImageIcon size={20} className="text-indigo-600" />
        </div>
        <input
          value={folder.name}
          onChange={e => updateFolderName(folder.id, e.target.value)}
          className="font-sans text-xl font-semibold bg-transparent outline-none text-stone-800 w-full placeholder-stone-400"
          placeholder="Name this group..."
          onPointerDown={e => e.stopPropagation()}
        />
        <span className="text-xs font-mono font-medium text-stone-500 bg-black/5 px-3 py-1.5 rounded-full shrink-0">
          {folder.images.length}
        </span>
      </div>

      {/* Content */}
      <div 
        className="bubble-content flex-1 min-h-0 p-5 overflow-y-auto custom-scrollbar"
        onPointerDown={e => e.stopPropagation()}
        onWheel={e => e.stopPropagation()}
      >
        <div className="grid grid-cols-3 gap-3">
          {folder.images.map(img => (
            <div 
              key={img.id} 
              className="img-container aspect-square rounded-2xl overflow-hidden bg-black/5 relative group cursor-pointer"
              onClick={() => onImageClick(img.url)}
            >
              <img 
                src={img.url} 
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" 
              />
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-300" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
});

export default function App() {
  const [folders, setFolders] = useState<FolderNode[]>([]);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState('');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  const transform = useRef({ x: 0, y: 0, scale: 1 });
  const scaleRef = useRef(1);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  
  const isPanning = useRef(false);
  const lastPanPos = useRef({ x: 0, y: 0 });

  const updateTransform = useCallback(() => {
    if (canvasRef.current) {
      canvasRef.current.style.transform = `translate(${transform.current.x}px, ${transform.current.y}px) scale(${transform.current.scale})`;
    }
  }, []);

  const updateFolderName = useCallback((id: string, newName: string) => {
    setFolders(prev => prev.map(f => f.id === id ? { ...f, name: newName } : f));
  }, []);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    setIsLoading(true);
    
    setLoadingProgress('Reading files...');
    const files = await processEntries(e.dataTransfer.items);
    
    setLoadingProgress('Organizing folders...');
    const groups = new Map<string, ImageItem[]>();
    files.forEach(({file, folderName}) => {
      if (!groups.has(folderName)) groups.set(folderName, []);
      groups.get(folderName)!.push({
        id: Math.random().toString(36).substring(7),
        file,
        url: URL.createObjectURL(file)
      });
    });

    const GAP_X = 520;
    const GAP_Y = 640;
    
    const totalFolders = folders.length + groups.size;
    const COLUMNS = Math.max(3, Math.ceil(Math.sqrt(totalFolders)));
    
    let startIndex = folders.length;
    
    const newFolders: FolderNode[] = [];
    groups.forEach((images, name) => {
      newFolders.push({
        id: Math.random().toString(36).substring(7),
        name,
        images,
        x: (startIndex % COLUMNS) * GAP_X,
        y: Math.floor(startIndex / COLUMNS) * GAP_Y
      });
      startIndex++;
    });

    setFolders(prev => [...prev, ...newFolders]);
    setIsLoading(false);
    setLoadingProgress('');
    
    // Auto-center if it's the first drop
    if (folders.length === 0 && newFolders.length > 0) {
      transform.current = { x: window.innerWidth / 2 - 240, y: window.innerHeight / 2 - 300, scale: 0.8 };
      scaleRef.current = 0.8;
      updateTransform();
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('.bubble-container')) return;

    if (e.button !== 0 && e.button !== 1) return;
    isPanning.current = true;
    lastPanPos.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isPanning.current) return;
    const dx = e.clientX - lastPanPos.current.x;
    const dy = e.clientY - lastPanPos.current.y;
    transform.current.x += dx;
    transform.current.y += dy;
    updateTransform();
    lastPanPos.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    isPanning.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('.bubble-content')) {
        return; // Let native scroll happen inside bubbles
      }

      e.preventDefault();

      const zoomSensitivity = 0.002;
      const delta = -e.deltaY * zoomSensitivity;
      
      const prevScale = transform.current.scale;
      const newScale = Math.min(Math.max(0.05, prevScale * Math.exp(delta)), 5);
      
      const rect = container.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      
      const newX = mouseX - (mouseX - transform.current.x) * (newScale / prevScale);
      const newY = mouseY - (mouseY - transform.current.y) * (newScale / prevScale);
      
      transform.current = { x: newX, y: newY, scale: newScale };
      scaleRef.current = newScale;
      updateTransform();
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleWheel);
  }, [updateTransform]);

  const zoom = (factor: number) => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const mouseX = rect.width / 2;
    const mouseY = rect.height / 2;
    
    const prevScale = transform.current.scale;
    const newScale = Math.min(Math.max(0.05, prevScale * factor), 5);
    
    const newX = mouseX - (mouseX - transform.current.x) * (newScale / prevScale);
    const newY = mouseY - (mouseY - transform.current.y) * (newScale / prevScale);
    
    transform.current = { x: newX, y: newY, scale: newScale };
    scaleRef.current = newScale;
    updateTransform();
  };

  const resetView = () => {
    if (folders.length > 0) {
      transform.current = { x: window.innerWidth / 2 - 240, y: window.innerHeight / 2 - 300, scale: 0.8 };
    } else {
      transform.current = { x: 0, y: 0, scale: 1 };
    }
    scaleRef.current = transform.current.scale;
    updateTransform();
  };

  return (
    <div 
      className="w-screen h-screen overflow-hidden bg-stone-100 relative font-sans text-stone-900"
      onDragOver={e => { e.preventDefault(); setIsDraggingOver(true); }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleDrop}
    >
      {folders.length === 0 && !isLoading ? (
        <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
          <div className={`flex flex-col items-center justify-center p-12 rounded-[3rem] border-2 border-dashed transition-all duration-300 ${isDraggingOver ? 'border-indigo-500 bg-indigo-50/80 scale-105' : 'border-stone-300 bg-white/60'} backdrop-blur-md max-w-lg text-center shadow-2xl`}>
            <div className="w-24 h-24 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center mb-8 shadow-inner">
              <UploadCloud size={48} strokeWidth={1.5} />
            </div>
            <h2 className="text-3xl font-semibold mb-4 tracking-tight">Drop your folders here</h2>
            <p className="text-stone-500 text-lg leading-relaxed">Drag and drop your folders containing images to create an infinite canvas view. We'll organize them into beautiful bubbles.</p>
          </div>
        </div>
      ) : null}

      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center z-50 bg-white/80 backdrop-blur-md">
          <div className="flex flex-col items-center bg-white p-8 rounded-3xl shadow-2xl border border-stone-100">
            <div className="w-12 h-12 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin mb-6" />
            <p className="text-lg font-medium text-stone-700">{loadingProgress || 'Loading...'}</p>
          </div>
        </div>
      )}

      {/* Canvas Container */}
      <div 
        ref={containerRef}
        className="w-full h-full canvas-bg cursor-grab active:cursor-grabbing touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        <div 
          ref={canvasRef}
          className="origin-top-left absolute top-0 left-0 will-change-transform"
          style={{ transform: `translate(${transform.current.x}px, ${transform.current.y}px) scale(${transform.current.scale})` }}
        >
          {folders.map(folder => (
            <FolderBubble 
              key={folder.id} 
              folder={folder} 
              scaleRef={scaleRef}
              onImageClick={setSelectedImage}
              updateFolderName={updateFolderName}
            />
          ))}
        </div>
      </div>

      {/* UI Controls Overlay */}
      {folders.length > 0 && (
        <div className="absolute bottom-10 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-white/90 backdrop-blur-xl p-2 rounded-2xl shadow-[0_8px_30px_rgb(0,0,0,0.08)] border border-stone-200/50 z-20">
          <button onClick={() => zoom(1.2)} className="p-3 hover:bg-stone-100 rounded-xl transition-colors text-stone-600 hover:text-stone-900">
            <ZoomIn size={20} />
          </button>
          <div className="w-px h-6 bg-stone-200" />
          <button 
            onClick={resetView} 
            className="px-5 py-2 font-medium text-sm hover:bg-stone-100 rounded-xl transition-colors text-stone-600 hover:text-stone-900"
          >
            Reset View
          </button>
          <div className="w-px h-6 bg-stone-200" />
          <button onClick={() => zoom(1 / 1.2)} className="p-3 hover:bg-stone-100 rounded-xl transition-colors text-stone-600 hover:text-stone-900">
            <ZoomOut size={20} />
          </button>
        </div>
      )}

      {/* Lightbox */}
      <AnimatePresence>
        {selectedImage && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex items-center justify-center bg-stone-900/95 backdrop-blur-md p-8"
            onClick={() => setSelectedImage(null)}
          >
            <motion.img 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              src={selectedImage} 
              className="max-w-full max-h-full object-contain rounded-lg shadow-2xl" 
              onClick={e => e.stopPropagation()}
            />
            <button 
              className="absolute top-8 right-8 p-4 bg-white/10 hover:bg-white/20 rounded-full text-white transition-colors backdrop-blur-md"
              onClick={() => setSelectedImage(null)}
            >
              <X size={24} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
