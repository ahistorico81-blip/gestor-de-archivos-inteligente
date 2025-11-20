import React, { useState, useEffect, useRef } from 'react';
import { Trash2, Save, Download, FileText, Plus, Camera, Search, FileSpreadsheet, File as FileIcon } from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

import { InventoryHeader, InventoryRecord, ExpedientValue } from './types';
import { extractTextFromImage } from './services/geminiService';
import { Button } from './components/Button';
import { InputField, SelectField } from './components/InputField';

// --- HELPER FUNCTIONS ---

// Helper to format date for display
const formatDate = (dateString: string) => {
  if (!dateString) return '';
  return new Date(dateString).toLocaleDateString('es-MX');
};

// --- COMPONENTS ---

export default function App() {
  // --- STATE ---
  
  // View Mode
  const [activeTab, setActiveTab] = useState<'capture' | 'consult'>('capture');

  // Global Database (Persisted)
  const [allRecords, setAllRecords] = useState<InventoryRecord[]>(() => {
    const saved = localStorage.getItem('inventory_db');
    return saved ? JSON.parse(saved) : [];
  });

  // Header Form State
  const [header, setHeader] = useState<InventoryHeader>({
    unidadAdministrativa: '',
    dependencia: '',
    numeroOficio: '',
    fechaOficio: new Date().toISOString().split('T')[0],
    participantes: ''
  });

  // Current Record Form State
  const [currentRecord, setCurrentRecord] = useState<Partial<InventoryRecord>>({
    numeroExpediente: '',
    nombreExpediente: '',
    numeroCaja: '',
    valorDocumental: ExpedientValue.ADMINISTRATIVO,
    observaciones: ''
  });

  // OCR / Image State
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [extractedText, setExtractedText] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // --- EFFECTS ---

  useEffect(() => {
    localStorage.setItem('inventory_db', JSON.stringify(allRecords));
  }, [allRecords]);

  // --- LOGIC: PROGRESSIVE NUMBER ---

  const getNextProgressiveNumber = (date: string): number => {
    // Filter records by the specific date provided
    const recordsForDate = allRecords.filter(r => r.fechaOficio === date);
    
    if (recordsForDate.length === 0) {
      return 1;
    }

    // Find max progressive number for this date
    const maxProg = Math.max(...recordsForDate.map(r => r.numeroProgresivo));
    return maxProg + 1;
  };

  // --- HANDLERS ---

  const handleHeaderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setHeader(prev => ({ ...prev, [name]: value }));
  };

  const handleRecordChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setCurrentRecord(prev => ({ ...prev, [name]: value }));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessingImage(true);
    setExtractedText(null);

    try {
      // Convert to Base64
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onloadend = async () => {
        const base64data = reader.result as string;
        // Remove header "data:image/jpeg;base64,"
        const base64Content = base64data.split(',')[1];
        const mimeType = file.type;

        try {
          const text = await extractTextFromImage(base64Content, mimeType);
          setExtractedText(text);
        } catch (err) {
          alert("Error al procesar la imagen con IA.");
        } finally {
          setIsProcessingImage(false);
        }
      };
    } catch (error) {
      console.error(error);
      setIsProcessingImage(false);
    }
  };

  // Text Selection Logic
  const handleTextSelection = () => {
    const selection = window.getSelection();
    if (selection && selection.toString().trim().length > 0) {
      const selectedText = selection.toString().trim();
      setCurrentRecord(prev => ({ ...prev, nombreExpediente: selectedText }));
      // Optional: Clear selection or notify user
    }
  };

  const handleSaveRecord = () => {
    // Validation
    if (!header.unidadAdministrativa || !header.dependencia || !header.fechaOficio || !header.numeroOficio) {
      alert("Por favor complete los datos de la cabecera (Unidad, Dependencia, Fecha, Oficio).");
      return;
    }
    if (!currentRecord.numeroExpediente || !currentRecord.nombreExpediente || !currentRecord.numeroCaja) {
      alert("Por favor complete los datos del expediente (Número, Nombre, Caja).");
      return;
    }

    const newRecord: InventoryRecord = {
      id: crypto.randomUUID(),
      numeroProgresivo: getNextProgressiveNumber(header.fechaOficio),
      numeroExpediente: currentRecord.numeroExpediente!,
      nombreExpediente: currentRecord.nombreExpediente!,
      numeroCaja: currentRecord.numeroCaja!,
      valorDocumental: currentRecord.valorDocumental as ExpedientValue,
      observaciones: currentRecord.observaciones || '',
      
      // Header data snapshot
      unidadAdministrativa: header.unidadAdministrativa,
      dependencia: header.dependencia,
      numeroOficio: header.numeroOficio,
      fechaOficio: header.fechaOficio,
      participantes: header.participantes,
      timestamp: Date.now()
    };

    setAllRecords(prev => [...prev, newRecord]);
    
    // Reset specific fields for "New Record" flow, keeping header intact
    setCurrentRecord({
      numeroExpediente: '',
      nombreExpediente: '',
      numeroCaja: '',
      valorDocumental: ExpedientValue.ADMINISTRATIVO,
      observaciones: ''
    });
    setExtractedText(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    
    alert("Registro guardado exitosamente.");
  };

  const handleDeleteRecord = (id: string) => {
    if (window.confirm("¿Está seguro de eliminar este registro?")) {
      setAllRecords(prev => prev.filter(r => r.id !== id));
    }
  };

  // --- EXPORT HANDLERS ---

  const exportToExcel = (data: InventoryRecord[]) => {
    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Inventario");
    XLSX.writeFile(workbook, `Inventario_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const exportToPDF = (data: InventoryRecord[]) => {
    const doc = new jsPDF();

    doc.setFontSize(18);
    doc.text("Reporte de Inventario Documental", 14, 22);
    doc.setFontSize(11);
    doc.text(`Fecha de generación: ${new Date().toLocaleDateString()}`, 14, 30);

    const tableData = data.map(row => [
      row.numeroProgresivo,
      formatDate(row.fechaOficio),
      row.numeroOficio,
      row.numeroExpediente,
      row.nombreExpediente,
      row.numeroCaja,
      row.valorDocumental,
      row.participantes
    ]);

    autoTable(doc, {
      head: [['#', 'Fecha', 'Oficio', 'Exp.', 'Nombre Expediente', 'Caja', 'Valor', 'Participantes']],
      body: tableData,
      startY: 40,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [79, 70, 229] } // Indigo 600
    });

    doc.save(`Inventario_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Navbar */}
      <nav className="bg-white shadow-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <FileText className="h-8 w-8 text-indigo-600" />
              <span className="ml-2 text-xl font-bold text-slate-800">GestorArchivo</span>
            </div>
            <div className="flex space-x-4 items-center">
              <button
                onClick={() => setActiveTab('capture')}
                className={`px-3 py-2 rounded-md text-sm font-medium ${activeTab === 'capture' ? 'bg-indigo-100 text-indigo-700' : 'text-slate-600 hover:text-slate-900'}`}
              >
                Captura
              </button>
              <button
                onClick={() => setActiveTab('consult')}
                className={`px-3 py-2 rounded-md text-sm font-medium ${activeTab === 'consult' ? 'bg-indigo-100 text-indigo-700' : 'text-slate-600 hover:text-slate-900'}`}
              >
                Consulta
              </button>
            </div>
          </div>
        </div>
      </nav>

      <main className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {activeTab === 'capture' && (
          <div className="space-y-6">
            {/* HEADER FORM */}
            <div className="bg-white shadow rounded-lg p-6 border-l-4 border-indigo-600">
              <h2 className="text-lg font-medium leading-6 text-slate-900 mb-4">Datos Generales (Cabecera)</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                <InputField 
                  label="Unidad Administrativa" 
                  name="unidadAdministrativa"
                  value={header.unidadAdministrativa}
                  onChange={handleHeaderChange}
                  placeholder="Ej. Dirección General"
                />
                <InputField 
                  label="Dependencia" 
                  name="dependencia"
                  value={header.dependencia}
                  onChange={handleHeaderChange}
                  placeholder="Ej. Secretaría de Finanzas"
                />
                <InputField 
                  label="Número de Oficio" 
                  name="numeroOficio"
                  value={header.numeroOficio}
                  onChange={handleHeaderChange}
                  placeholder="Ej. OF-2023-001"
                />
                <InputField 
                  label="Fecha de Oficio" 
                  type="date"
                  name="fechaOficio"
                  value={header.fechaOficio}
                  onChange={handleHeaderChange}
                />
                <div className="md:col-span-2">
                  <InputField 
                    label="Participantes en Elaboración" 
                    name="participantes"
                    value={header.participantes}
                    onChange={handleHeaderChange}
                    placeholder="Nombres separados por coma"
                  />
                </div>
              </div>
            </div>

            {/* RECORD FORM */}
            <div className="bg-white shadow rounded-lg p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-medium leading-6 text-slate-900">Nuevo Expediente</h2>
                <span className="text-sm text-slate-500 bg-slate-100 px-2 py-1 rounded">
                  Siguiente Progresivo: <strong>{getNextProgressiveNumber(header.fechaOficio)}</strong>
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Left Col: Form Fields */}
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <InputField 
                      label="Número de Expediente" 
                      name="numeroExpediente"
                      value={currentRecord.numeroExpediente}
                      onChange={handleRecordChange}
                      placeholder="Manual"
                    />
                    <InputField 
                      label="Número de Caja" 
                      name="numeroCaja"
                      value={currentRecord.numeroCaja}
                      onChange={handleRecordChange}
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Nombre del Expediente</label>
                    <div className="flex gap-2">
                      <input
                        className="flex-grow rounded-md border-slate-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border"
                        name="nombreExpediente"
                        value={currentRecord.nombreExpediente}
                        onChange={handleRecordChange}
                        placeholder="Escriba o seleccione texto de la imagen..."
                      />
                    </div>
                    <p className="text-xs text-slate-500 mt-1">Tip: Tome una foto y seleccione el texto para llenar esto automáticamente.</p>
                  </div>

                  <SelectField 
                    label="Valor Documental"
                    name="valorDocumental"
                    value={currentRecord.valorDocumental}
                    onChange={handleRecordChange}
                    options={[
                      { label: 'Administrativo', value: ExpedientValue.ADMINISTRATIVO },
                      { label: 'Contable', value: ExpedientValue.CONTABLE },
                      { label: 'Legal', value: ExpedientValue.LEGAL },
                    ]}
                  />

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Observaciones / Nueva Información</label>
                    <textarea
                      className="w-full rounded-md border-slate-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm p-2 border"
                      rows={3}
                      name="observaciones"
                      value={currentRecord.observaciones}
                      onChange={handleRecordChange}
                    />
                  </div>

                  <div className="pt-4 flex gap-3">
                    <Button onClick={handleSaveRecord} icon={<Save size={18}/>}>
                      Guardar Registro
                    </Button>
                    <Button 
                      variant="secondary" 
                      onClick={() => setCurrentRecord({
                        numeroExpediente: '',
                        nombreExpediente: '',
                        numeroCaja: '',
                        valorDocumental: ExpedientValue.ADMINISTRATIVO,
                        observaciones: ''
                      })}
                      icon={<Plus size={18}/>}
                    >
                      Limpiar
                    </Button>
                  </div>
                </div>

                {/* Right Col: Image & AI */}
                <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                  <label className="block text-sm font-medium text-slate-700 mb-2">Asistente IA - Nombre del Expediente</label>
                  
                  <div className="mb-4">
                     <div className="flex items-center justify-center w-full">
                        <label htmlFor="dropzone-file" className="flex flex-col items-center justify-center w-full h-32 border-2 border-slate-300 border-dashed rounded-lg cursor-pointer bg-white hover:bg-slate-50">
                            <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                <Camera className="w-8 h-8 mb-2 text-slate-400" />
                                <p className="text-sm text-slate-500"><span className="font-semibold">Click para subir foto</span> o tomar foto</p>
                            </div>
                            <input 
                              id="dropzone-file" 
                              type="file" 
                              accept="image/*" 
                              capture="environment"
                              className="hidden" 
                              ref={fileInputRef}
                              onChange={handleImageUpload}
                            />
                        </label>
                    </div> 
                  </div>

                  {isProcessingImage && (
                    <div className="flex items-center justify-center text-indigo-600 py-4">
                      <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-indigo-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Analizando imagen con Gemini...
                    </div>
                  )}

                  {!isProcessingImage && extractedText && (
                    <div className="animate-fade-in">
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-xs font-semibold text-slate-500 uppercase">Texto Detectado</span>
                        <span className="text-xs text-indigo-600">Seleccione texto para copiar al nombre</span>
                      </div>
                      <div 
                        className="bg-white p-3 rounded border border-slate-200 text-sm text-slate-700 h-48 overflow-y-auto cursor-text selection:bg-indigo-200 selection:text-indigo-900"
                        onMouseUp={handleTextSelection}
                        onTouchEnd={handleTextSelection}
                      >
                        {extractedText}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* PREVIEW TABLE (Current Session or Recent) */}
            <div className="mt-8">
              <h3 className="text-lg font-medium text-slate-900 mb-4">Registros Recientes</h3>
              <div className="overflow-x-auto shadow ring-1 ring-black ring-opacity-5 md:rounded-lg">
                <table className="min-w-full divide-y divide-slate-300 bg-white">
                  <thead className="bg-slate-50">
                    <tr>
                      <th scope="col" className="py-3.5 pl-4 pr-3 text-left text-sm font-semibold text-slate-900 sm:pl-6">Prog.</th>
                      <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-slate-900">Expediente</th>
                      <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-slate-900">Nombre</th>
                      <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-slate-900">Caja</th>
                      <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-slate-900">Valor</th>
                      <th scope="col" className="relative py-3.5 pl-3 pr-4 sm:pr-6">
                        <span className="sr-only">Acciones</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {allRecords.slice(-5).reverse().map((record) => (
                      <tr key={record.id}>
                        <td className="whitespace-nowrap py-4 pl-4 pr-3 text-sm font-medium text-slate-900 sm:pl-6">{record.numeroProgresivo}</td>
                        <td className="whitespace-nowrap px-3 py-4 text-sm text-slate-500">{record.numeroExpediente}</td>
                        <td className="px-3 py-4 text-sm text-slate-500">{record.nombreExpediente}</td>
                        <td className="whitespace-nowrap px-3 py-4 text-sm text-slate-500">{record.numeroCaja}</td>
                        <td className="whitespace-nowrap px-3 py-4 text-sm text-slate-500">
                          <span className={`inline-flex rounded-full px-2 text-xs font-semibold leading-5 ${
                            record.valorDocumental === ExpedientValue.LEGAL ? 'bg-red-100 text-red-800' :
                            record.valorDocumental === ExpedientValue.CONTABLE ? 'bg-green-100 text-green-800' :
                            'bg-blue-100 text-blue-800'
                          }`}>
                            {record.valorDocumental}
                          </span>
                        </td>
                        <td className="relative whitespace-nowrap py-4 pl-3 pr-4 text-right text-sm font-medium sm:pr-6">
                          <button onClick={() => handleDeleteRecord(record.id)} className="text-red-600 hover:text-red-900">
                            <Trash2 size={18} />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {allRecords.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-sm text-slate-500">No hay registros aún.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'consult' && (
          <ConsultationView records={allRecords} onExportExcel={exportToExcel} onExportPDF={exportToPDF} onDelete={handleDeleteRecord} />
        )}

      </main>
    </div>
  );
}

// --- SUB-COMPONENT: CONSULTATION VIEW ---

interface ConsultationViewProps {
  records: InventoryRecord[];
  onExportExcel: (data: InventoryRecord[]) => void;
  onExportPDF: (data: InventoryRecord[]) => void;
  onDelete: (id: string) => void;
}

function ConsultationView({ records, onExportExcel, onExportPDF, onDelete }: ConsultationViewProps) {
  const [filters, setFilters] = useState({
    fechaOficio: '',
    participantes: '',
  });

  const filteredRecords = records.filter(r => {
    const matchDate = filters.fechaOficio ? r.fechaOficio === filters.fechaOficio : true;
    const matchParticipants = filters.participantes 
      ? r.participantes.toLowerCase().includes(filters.participantes.toLowerCase()) 
      : true;
    return matchDate && matchParticipants;
  });

  return (
    <div className="space-y-6">
      <div className="bg-white shadow rounded-lg p-6">
        <h2 className="text-lg font-medium text-slate-900 mb-4 flex items-center gap-2">
          <Search size={20} /> Filtros de Consulta
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <InputField 
            label="Filtrar por Fecha de Oficio"
            type="date"
            value={filters.fechaOficio}
            onChange={(e) => setFilters(prev => ({...prev, fechaOficio: e.target.value}))}
          />
          <InputField 
            label="Filtrar por Participantes"
            placeholder="Nombre del participante..."
            value={filters.participantes}
            onChange={(e) => setFilters(prev => ({...prev, participantes: e.target.value}))}
          />
          <div className="mb-4 flex gap-2">
             <Button variant="outline" onClick={() => setFilters({fechaOficio: '', participantes: ''})}>Limpiar</Button>
          </div>
        </div>
      </div>

      <div className="bg-white shadow rounded-lg p-6">
        <div className="flex flex-col sm:flex-row justify-between items-center mb-4 gap-4">
          <div>
            <h2 className="text-lg font-medium text-slate-900">Resultados ({filteredRecords.length})</h2>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onExportExcel(filteredRecords)} icon={<FileSpreadsheet size={18}/>}>
              Excel
            </Button>
            <Button variant="outline" onClick={() => onExportPDF(filteredRecords)} icon={<FileIcon size={18}/>}>
              PDF
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto border rounded-lg">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Fecha Oficio</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Prog.</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Oficio</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Expediente</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Nombre</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Participantes</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-slate-500 uppercase tracking-wider">Acciones</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {filteredRecords.length > 0 ? (
                filteredRecords.map((record) => (
                  <tr key={record.id} className="hover:bg-slate-50">
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-900">{formatDate(record.fechaOficio)}</td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-500 font-mono">{record.numeroProgresivo}</td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-500">{record.numeroOficio}</td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-slate-500">{record.numeroExpediente}</td>
                    <td className="px-4 py-4 text-sm text-slate-500 max-w-xs truncate" title={record.nombreExpediente}>{record.nombreExpediente}</td>
                    <td className="px-4 py-4 text-sm text-slate-500 max-w-xs truncate">{record.participantes}</td>
                    <td className="px-4 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <button onClick={() => onDelete(record.id)} className="text-red-600 hover:text-red-900" title="Eliminar">
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500">No se encontraron registros con los filtros actuales.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}