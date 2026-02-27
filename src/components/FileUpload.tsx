import React, { useCallback, useState } from 'react';
import { useDropzone, DropzoneOptions } from 'react-dropzone';
import { FileText, UploadCloud } from 'lucide-react';

interface FileUploadProps {
  onFileUpload: (file: File) => void;
}

export default function FileUpload({ onFileUpload }: FileUploadProps) {
  const [fileName, setFileName] = useState<string | null>(null);

  const onDrop = useCallback((acceptedFiles: File[], fileRejections: any, event: any) => {
    if (acceptedFiles.length > 0) {
      const file = acceptedFiles[0];
      setFileName(file.name);
      onFileUpload(file);
    }
  }, [onFileUpload]);

  const dropzoneOptions = {
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
    },
    multiple: false,
    onDragEnter: undefined, // Satisfy DropzoneOptions type
    onDragOver: undefined,  // Satisfy DropzoneOptions type
    onDragLeave: undefined, // Satisfy DropzoneOptions type
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone(dropzoneOptions);

  return (
    <div
      {...getRootProps()}
      className={`flex flex-col items-center justify-center w-full p-6 border-2 border-dashed rounded-lg cursor-pointer transition-colors
        ${isDragActive ? 'border-blue-500 bg-blue-50' : 'border-gray-300 bg-gray-50 hover:bg-gray-100'}
      `}
    >
      <input {...getInputProps()} />
      {fileName ? (
        <div className="flex items-center gap-2 text-gray-700">
          <FileText className="w-5 h-5" />
          <span>{fileName}</span>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-2 text-gray-500">
          <UploadCloud className="w-8 h-8" />
          {isDragActive ? (
            <p className="text-blue-600">Drop the PDF resume here ...</p>
          ) : (
            <p>Drag 'n' drop your PDF resume here, or click to select file</p>
          )}
          <p className="text-sm text-gray-400">(Only PDF files are supported)</p>
        </div>
      )}
    </div>
  );
}