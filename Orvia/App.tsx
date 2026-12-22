import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, useNavigation } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import XLSX from 'xlsx';
import JSZip from 'jszip';

import {
  completeTask, deleteTask, getDocuments, getFinanceEntries, getNotes, getProcedures,
  getTasks, initializeDatabase, reopenTask, saveDocument, saveFinanceEntry,
  saveNote, saveProcedure, saveTask, getSetting, setSetting, getTrash,
  restoreTask, deleteProcedure, OrviaTask, Procedure, Note, FinanceEntry, DocumentRecord,
} from './src/database';
import { Card, Field, ModalSheet, PrimaryButton, SectionTitle } from './src/components';
import { colors, spacing } from './src/theme';
import { cancelTaskReminder, scheduleTaskReminder } from './src/notifications';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function appDate(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function todayTasks(tasks: OrviaTask[]) {
  const today = appDate();
  return tasks.filter((task) => task.status !== 'completed' && (!task.due_date || task.due_date === today));
}

function TaskEditor({ visible, onClose, onSaved, task }: {
  visible: boolean; onClose: () => void; onSaved: () => void; task?: OrviaTask;
}) {
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [dueDate, setDueDate] = useState(task?.due_date ?? appDate());
  const [dueTime, setDueTime] = useState(task?.due_time ?? '');
  const [priority, setPriority] = useState(task?.priority ?? 'medium');

  useEffect(() => {
    setTitle(task?.title ?? '');
    setDescription(task?.description ?? '');
    setDueDate(task?.due_date ?? appDate());
    setDueTime(task?.due_time ?? '');
    setPriority(task?.priority ?? 'medium');
  }, [task, visible]);

  const save = async () => {
    if (!title.trim()) return Alert.alert('Datos incompletos', 'Escribe un título para la tarea.');
    const id = saveTask({
      id: task?.id,
      title: title.trim(),
      description: description.trim(),
      due_date: dueDate || null,
      due_time: dueTime || null,
      priority,
      status: task?.status ?? 'pending',
      category: '',
    });
    await scheduleTaskReminder(id, title.trim(), dueDate || null, dueTime || null);
    onSaved();
    onClose();
  };

  return (
    <ModalSheet visible={visible} title={task ? 'Editar tarea' : 'Nueva tarea'} onClose={onClose}>
      <Field label="Título" value={title} onChangeText={setTitle} placeholder="Ej. Pagar tarjeta" />
      <Field label="Descripción" value={description} onChangeText={setDescription} placeholder="Detalles opcionales" multiline />
      <Field label="Fecha AAAA-MM-DD" value={dueDate} onChangeText={setDueDate} placeholder="2026-12-22" />
      <Field label="Hora HH:MM" value={dueTime} onChangeText={setDueTime} placeholder="18:00" />
      <Text style={styles.fieldLabel}>Prioridad</Text>
      <View style={styles.priorityRow}>
        {(['low', 'medium', 'high', 'urgent'] as const).map((item) => (
          <Pressable key={item} onPress={() => setPriority(item)}
            style={[styles.priorityChip, priority === item && styles.priorityChipActive]}>
            <Text style={[styles.priorityText, priority === item && { color: colors.background }]}>
              {item === 'low' ? 'Baja' : item === 'medium' ? 'Media' : item === 'high' ? 'Alta' : 'Urgente'}
            </Text>
          </Pressable>
        ))}
      </View>
      <PrimaryButton label="Guardar tarea" icon="checkmark" onPress={save} />
    </ModalSheet>
  );
}

function HomeScreen() {
  const navigation = useNavigation<any>();
  const [tasks, setTasks] = useState<OrviaTask[]>([]);
  const [procedures, setProcedures] = useState<Procedure[]>([]);
  const [finance, setFinance] = useState<FinanceEntry[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);

  const refresh = () => {
    setTasks(getTasks());
    setProcedures(getProcedures());
    setFinance(getFinanceEntries());
    setDocuments(getDocuments());
  };
  useEffect(() => {
    refresh();
    const unsubscribe = navigation.addListener('tabPress', refresh);
    return unsubscribe;
  }, [navigation]);

  const current = todayTasks(tasks);
  const completed = tasks.filter((item) => item.status === 'completed').length;
  const percentage = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;
  const pendingPayments = finance.filter((item) => !item.paid).reduce((sum, item) => sum + item.amount, 0);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.homeHeader}>
          <View>
            <Text style={styles.eyebrow}>ORVIA</Text>
            <Text style={styles.title}>Hola, {getSetting('user_name') || 'organizador'}</Text>
            <Text style={styles.subtitle}>{new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}</Text>
          </View>
          <Pressable style={styles.avatar} onPress={() => navigation.navigate('Más')}>
            <Ionicons name="person-outline" size={22} color={colors.primary} />
          </Pressable>
        </View>

        <Card style={styles.progressCard}>
          <View style={styles.progressCircle}><Text style={styles.progressNumber}>{percentage}%</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Progreso personal</Text>
            <Text style={styles.cardText}>{completed} completadas · {tasks.length - completed} pendientes</Text>
          </View>
        </Card>

        <SectionTitle title="Hoy" action={<Pressable onPress={() => navigation.navigate('Agenda')}><Text style={styles.link}>Ver agenda</Text></Pressable>} />
        {current.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Ionicons name="sunny-outline" size={28} color={colors.primary} />
            <Text style={styles.emptyTitle}>Tu día está despejado</Text>
            <Text style={styles.emptyText}>Crea una tarea cuando necesites organizar algo.</Text>
          </Card>
        ) : current.map((task) => (
          <Pressable key={task.id} style={styles.taskRow} onPress={() => navigation.navigate('Tareas')}>
            <View style={[styles.taskDot, task.priority === 'urgent' && { backgroundColor: colors.urgent }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.taskTitle}>{task.title}</Text>
              {task.due_time ? <Text style={styles.taskMeta}>{task.due_time}</Text> : null}
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.secondary} />
          </Pressable>
        ))}

        <SectionTitle title="Resumen" />
        <View style={styles.metricsGrid}>
          <Card style={styles.metric}><Ionicons name="briefcase-outline" size={21} color={colors.primary} /><Text style={styles.metricNumber}>{procedures.filter((p) => p.status === 'active').length}</Text><Text style={styles.metricLabel}>Trámites</Text></Card>
          <Card style={styles.metric}><Ionicons name="wallet-outline" size={21} color={colors.warning} /><Text style={styles.metricNumber}>${pendingPayments.toFixed(0)}</Text><Text style={styles.metricLabel}>Pendiente</Text></Card>
          <Card style={styles.metric}><Ionicons name="document-outline" size={21} color={colors.success} /><Text style={styles.metricNumber}>{documents.length}</Text><Text style={styles.metricLabel}>Documentos</Text></Card>
        </View>

        <SectionTitle title="Accesos rápidos" />
        <View style={styles.quickGrid}>
          {[
            ['Nueva tarea', 'add-circle-outline', 'Tareas'],
            ['Nueva nota', 'document-text-outline', 'Más'],
            ['Finanzas', 'wallet-outline', 'Más'],
            ['Escanear', 'camera-outline', 'Más'],
          ].map(([label, icon, route]) => (
            <Pressable key={label} style={styles.quick} onPress={() => navigation.navigate(route)}>
              <Ionicons name={icon as any} size={24} color={colors.primary} />
              <Text style={styles.quickText}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function TasksScreen() {
  const [tasks, setTasks] = useState<OrviaTask[]>([]);
  const [editor, setEditor] = useState(false);
  const [selected, setSelected] = useState<OrviaTask>();
  const refresh = () => setTasks(getTasks());
  useEffect(refresh, []);

  const openEditor = (task?: OrviaTask) => { setSelected(task); setEditor(true); };
  const toggle = async (task: OrviaTask) => {
    if (task.status === 'completed') reopenTask(task.id);
    else {
      completeTask(task.id);
      await cancelTaskReminder(task.id);
    }
    refresh();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.screenHeader}>
        <Text style={styles.screenTitle}>Tareas</Text>
        <Pressable style={styles.headerButton} onPress={() => openEditor()}><Ionicons name="add" size={24} color={colors.background} /></Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        {tasks.length === 0 ? (
          <Card style={styles.emptyCard}><Ionicons name="checkbox-outline" size={34} color={colors.primary} /><Text style={styles.emptyTitle}>Sin tareas registradas</Text><Text style={styles.emptyText}>Empieza con una acción concreta y breve.</Text></Card>
        ) : tasks.map((task) => (
          <View key={task.id} style={[styles.taskCard, task.status === 'completed' && { opacity: 0.6 }]}>
            <Pressable onPress={() => toggle(task)} style={[styles.check, task.status === 'completed' && styles.checkDone]}>
              {task.status === 'completed' && <Ionicons name="checkmark" size={16} color={colors.background} />}
            </Pressable>
            <Pressable style={{ flex: 1 }} onPress={() => openEditor(task)}>
              <Text style={[styles.taskTitle, task.status === 'completed' && styles.completedText]}>{task.title}</Text>
              <Text style={styles.taskMeta}>{task.due_date || 'Sin fecha'}{task.due_time ? ` · ${task.due_time}` : ''} · {task.priority}</Text>
            </Pressable>
            <Pressable hitSlop={10} onPress={() => Alert.alert('Eliminar tarea', 'Se moverá a la papelera.', [
              { text: 'Cancelar', style: 'cancel' }, { text: 'Eliminar', style: 'destructive', onPress: () => { deleteTask(task.id); cancelTaskReminder(task.id); refresh(); } },
            ])}><Ionicons name="trash-outline" size={19} color={colors.urgent} /></Pressable>
          </View>
        ))}
      </ScrollView>
      <TaskEditor visible={editor} task={selected} onClose={() => setEditor(false)} onSaved={refresh} />
    </SafeAreaView>
  );
}

function AgendaScreen() {
  const [tasks, setTasks] = useState<OrviaTask[]>([]);
  useEffect(() => setTasks(getTasks()), []);
  const groups = useMemo(() => {
    const map = new Map<string, OrviaTask[]>();
    tasks.forEach((task) => {
      const key = task.due_date || 'Sin fecha';
      map.set(key, [...(map.get(key) ?? []), task]);
    });
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [tasks]);
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.screenHeader}><Text style={styles.screenTitle}>Agenda</Text></View>
      <ScrollView contentContainerStyle={styles.scroll}>
        {groups.length === 0 ? <Card style={styles.emptyCard}><Ionicons name="calendar-outline" size={34} color={colors.primary} /><Text style={styles.emptyTitle}>Sin eventos registrados</Text></Card> : groups.map(([date, items]) => (
          <View key={date}>
            <Text style={styles.dateHeading}>{date === appDate() ? 'Hoy' : date}</Text>
            {items.map((task) => (
              <Card key={task.id} style={styles.agendaItem}>
                <View style={[styles.timeBlock]}><Text style={styles.timeText}>{task.due_time || 'Todo el día'}</Text></View>
                <View style={{ flex: 1 }}><Text style={styles.taskTitle}>{task.title}</Text><Text style={styles.taskMeta}>{task.description || 'Sin descripción'}</Text></View>
              </Card>
            ))}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function ProceduresScreen() {
  const [items, setItems] = useState<Procedure[]>([]);
  const [editor, setEditor] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const refresh = () => setItems(getProcedures());
  useEffect(refresh, []);

  const save = () => {
    if (!title.trim()) return;
    saveProcedure({ title: title.trim(), description: description.trim() });
    setTitle(''); setDescription(''); setEditor(false); refresh();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.screenHeader}>
        <Text style={styles.screenTitle}>Trámites</Text>
        <Pressable style={styles.headerButton} onPress={() => setEditor(true)}><Ionicons name="add" size={24} color={colors.background} /></Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        {items.length === 0 ? (
          <Card style={styles.emptyCard}><Ionicons name="briefcase-outline" size={34} color={colors.primary} /><Text style={styles.emptyTitle}>No tienes trámites activos</Text><Text style={styles.emptyText}>Agrupa requisitos, documentos y tareas en un solo lugar.</Text></Card>
        ) : items.map((item) => (
          <Card key={item.id} style={styles.listCard}>
            <View style={styles.cardIcon}><Ionicons name="briefcase-outline" size={22} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.taskTitle}>{item.title}</Text>
              <Text style={styles.taskMeta}>{item.description || 'Trámite activo'}</Text>
            </View>
            <Pressable onPress={() => Alert.alert('Eliminar trámite', 'Se moverá a la papelera.', [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Eliminar', style: 'destructive', onPress: () => { deleteProcedure(item.id); refresh(); } },
            ])}><Ionicons name="trash-outline" size={19} color={colors.urgent} /></Pressable>
          </Card>
        ))}
      </ScrollView>
      <ModalSheet visible={editor} title="Nuevo trámite" onClose={() => setEditor(false)}>
        <Field label="Nombre" value={title} onChangeText={setTitle} placeholder="Ej. Renovación de pasaporte" />
        <Field label="Descripción" value={description} onChangeText={setDescription} placeholder="Notas generales" multiline />
        <PrimaryButton label="Crear trámite" icon="briefcase-outline" onPress={save} />
      </ModalSheet>
    </SafeAreaView>
  );
}

function CreateScreen({ navigation }: any) {
  const actions = [
    ['Crear tarea', 'checkbox-outline', 'Tareas'],
    ['Crear trámite', 'briefcase-outline', 'Trámites'],
    ['Crear nota', 'document-text-outline', 'Notas'],
    ['Registrar gasto', 'wallet-outline', 'Finanzas'],
  ];
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.screenHeader}><Text style={styles.screenTitle}>Crear</Text></View>
      <View style={styles.createGrid}>
        {actions.map(([label, icon, route]) => (
          <Pressable key={label} style={styles.createCard} onPress={() => route === 'Notas' ? navigation.navigate('Más', { module: 'Notas' }) : navigation.navigate(route)}>
            <View style={styles.createIcon}><Ionicons name={icon as any} size={28} color={colors.primary} /></View>
            <Text style={styles.createLabel}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

function NotesModule({ onBack }: { onBack: () => void }) {
  const [items, setItems] = useState<Note[]>([]);
  const [editor, setEditor] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const refresh = () => setItems(getNotes());
  useEffect(refresh, []);
  const save = () => {
    if (!title.trim()) return;
    saveNote({ title: title.trim(), body: body.trim() }); setEditor(false); setTitle(''); setBody(''); refresh();
  };
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.moduleHeader}><Pressable onPress={onBack}><Ionicons name="chevron-back" size={24} color={colors.text} /></Pressable><Text style={styles.moduleTitle}>Notas</Text><Pressable onPress={() => setEditor(true)}><Ionicons name="add" size={24} color={colors.primary} /></Pressable></View>
      <ScrollView contentContainerStyle={styles.scroll}>
        {items.length === 0 ? <Card style={styles.emptyCard}><Text style={styles.emptyTitle}>Bandeja vacía</Text><Text style={styles.emptyText}>Captura ideas sin clasificarlas todavía.</Text></Card> : items.map((item) => (
          <Card key={item.id} style={styles.listCard}><View style={{ flex: 1 }}><Text style={styles.taskTitle}>{item.title}</Text><Text style={styles.taskMeta}>{item.body || 'Sin contenido'}</Text></View></Card>
        ))}
      </ScrollView>
      <ModalSheet visible={editor} title="Nueva nota" onClose={() => setEditor(false)}>
        <Field label="Título" value={title} onChangeText={setTitle} />
        <Field label="Contenido" value={body} onChangeText={setBody} multiline />
        <PrimaryButton label="Guardar nota" icon="save-outline" onPress={save} />
      </ModalSheet>
    </View>
  );
}

function FinanceModule({ onBack }: { onBack: () => void }) {
  const [items, setItems] = useState<FinanceEntry[]>([]);
  const [editor, setEditor] = useState(false);
  const [concept, setConcept] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('ARS');
  const refresh = () => setItems(getFinanceEntries());
  useEffect(refresh, []);
  const save = () => {
    const value = Number(amount.replace(',', '.'));
    if (!concept.trim() || !Number.isFinite(value)) return;
    saveFinanceEntry({ concept: concept.trim(), amount: value, currency, kind: 'expense', due_date: appDate(), category: '', paid: 0 });
    setEditor(false); setConcept(''); setAmount(''); refresh();
  };
  const pending = items.filter((item) => !item.paid).reduce((sum, item) => sum + item.amount, 0);
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.moduleHeader}><Pressable onPress={onBack}><Ionicons name="chevron-back" size={24} color={colors.text} /></Pressable><Text style={styles.moduleTitle}>Finanzas personales</Text><Pressable onPress={() => setEditor(true)}><Ionicons name="add" size={24} color={colors.primary} /></Pressable></View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card style={styles.progressCard}><Ionicons name="wallet-outline" size={32} color={colors.warning} /><View><Text style={styles.cardTitle}>Pendiente</Text><Text style={styles.metricNumber}>${pending.toFixed(2)}</Text></View></Card>
        {items.map((item) => <Card key={item.id} style={styles.listCard}><View style={{ flex: 1 }}><Text style={styles.taskTitle}>{item.concept}</Text><Text style={styles.taskMeta}>{item.currency} · {item.category || 'Sin categoría'}</Text></View><Text style={styles.money}>${item.amount.toFixed(2)}</Text></Card>)}
      </ScrollView>
      <ModalSheet visible={editor} title="Registrar gasto" onClose={() => setEditor(false)}>
        <Field label="Concepto" value={concept} onChangeText={setConcept} />
        <Field label="Importe" value={amount} onChangeText={setAmount} keyboardType="numeric" />
        <Field label="Moneda" value={currency} onChangeText={setCurrency} />
        <PrimaryButton label="Guardar gasto" icon="wallet-outline" onPress={save} />
      </ModalSheet>
    </View>
  );
}

function DocumentsModule({ onBack }: { onBack: () => void }) {
  const [items, setItems] = useState<DocumentRecord[]>([]);
  const refresh = () => setItems(getDocuments());
  useEffect(refresh, []);
  const importDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    const destination = `${FileSystem.documentDirectory}orvia-documents/${Date.now()}-${asset.name}`;
    await FileSystem.makeDirectoryAsync(`${FileSystem.documentDirectory}orvia-documents/`, { intermediates: true });
    await FileSystem.copyAsync({ from: asset.uri, to: destination });
    saveDocument({ name: asset.name, uri: destination, mime_type: asset.mimeType || '', size: asset.size || 0, procedure_id: null });
    refresh();
  };
  const capture = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return Alert.alert('Permiso requerido', 'ORVIA necesita acceso a la cámara para capturar documentos.');
    const photo = await ImagePicker.launchCameraAsync({ quality: 0.8 });
    if (photo.canceled || !photo.assets[0]) return;
    const asset = photo.assets[0];
    const destination = `${FileSystem.documentDirectory}orvia-documents/${Date.now()}.jpg`;
    await FileSystem.makeDirectoryAsync(`${FileSystem.documentDirectory}orvia-documents/`, { intermediates: true });
    await FileSystem.copyAsync({ from: asset.uri, to: destination });
    saveDocument({ name: `Documento ${new Date().toLocaleDateString()}.jpg`, uri: destination, mime_type: 'image/jpeg', size: 0, procedure_id: null });
    refresh();
  };
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.moduleHeader}><Pressable onPress={onBack}><Ionicons name="chevron-back" size={24} color={colors.text} /></Pressable><Text style={styles.moduleTitle}>Documentos</Text></View>
      <View style={styles.documentActions}><Pressable style={styles.smallAction} onPress={importDocument}><Ionicons name="folder-open-outline" size={22} color={colors.primary} /><Text style={styles.smallActionText}>Importar</Text></Pressable><Pressable style={styles.smallAction} onPress={capture}><Ionicons name="camera-outline" size={22} color={colors.primary} /><Text style={styles.smallActionText}>Capturar</Text></Pressable></View>
      <ScrollView contentContainerStyle={styles.scroll}>
        {items.length === 0 ? <Card style={styles.emptyCard}><Ionicons name="document-outline" size={34} color={colors.primary} /><Text style={styles.emptyTitle}>Sin documentos</Text></Card> : items.map((item) => (
          <Pressable key={item.id} onPress={() => Sharing.shareAsync(item.uri)}><Card style={styles.listCard}><Ionicons name="document-text-outline" size={24} color={colors.primary} /><View style={{ flex: 1, marginLeft: 12 }}><Text style={styles.taskTitle}>{item.name}</Text><Text style={styles.taskMeta}>{item.mime_type || 'Archivo local'}</Text></View><Ionicons name="share-outline" size={20} color={colors.secondary} /></Card></Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

async function exportExcel() {
  const tasks = getTasks();
  const sheet = XLSX.utils.json_to_sheet(tasks.map((task) => ({
    Título: task.title,
    Estado: task.status,
    Prioridad: task.priority,
    Fecha: task.due_date || '',
    Hora: task.due_time || '',
    Descripción: task.description,
  })));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, 'Tareas');
  const base64 = XLSX.write(workbook, { type: 'base64', bookType: 'xlsx' });
  const uri = `${FileSystem.cacheDirectory}orvia-tareas.xlsx`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: 'base64' });
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', dialogTitle: 'Exportar Excel' });
  else Alert.alert('Archivo generado', uri);
}

async function createBackup() {
  const zip = new JSZip();
  zip.file('manifest.json', JSON.stringify({
    application: 'ORVIA',
    formatVersion: 1,
    createdAt: new Date().toISOString(),
  }, null, 2));
  zip.file('tasks.json', JSON.stringify(getTasks(true), null, 2));
  zip.file('procedures.json', JSON.stringify(getProcedures(), null, 2));
  zip.file('notes.json', JSON.stringify(getNotes(), null, 2));
  zip.file('finance.json', JSON.stringify(getFinanceEntries(), null, 2));
  zip.file('documents.json', JSON.stringify(getDocuments(), null, 2));
  for (const document of getDocuments()) {
    const info = await FileSystem.getInfoAsync(document.uri);
    if (info.exists) {
      const base64 = await FileSystem.readAsStringAsync(document.uri, { encoding: 'base64' });
      zip.file(`files/${document.name}`, base64, { base64: true });
    }
  }
  const base64 = await zip.generateAsync({ type: 'base64' });
  const uri = `${FileSystem.cacheDirectory}orvia-backup-${appDate()}.zip`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: 'base64' });
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/zip', dialogTitle: 'Compartir copia de seguridad ORVIA' });
  else Alert.alert('Copia creada', uri);
}

function SearchModule({ onBack }: { onBack: () => void }) {
  const [query, setQuery] = useState('');
  const results = useMemo(() => {
    if (!query.trim()) return [];
    const needle = query.toLowerCase();
    const taskResults = getTasks().filter((item) => `${item.title} ${item.description}`.toLowerCase().includes(needle)).map((item) => ({ id: `task-${item.id}`, title: item.title, kind: 'Tarea' }));
    const procedureResults = getProcedures().filter((item) => `${item.title} ${item.description}`.toLowerCase().includes(needle)).map((item) => ({ id: `procedure-${item.id}`, title: item.title, kind: 'Trámite' }));
    const noteResults = getNotes().filter((item) => `${item.title} ${item.body}`.toLowerCase().includes(needle)).map((item) => ({ id: `note-${item.id}`, title: item.title, kind: 'Nota' }));
    return [...taskResults, ...procedureResults, ...noteResults];
  }, [query]);
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.moduleHeader}><Pressable onPress={onBack}><Ionicons name="chevron-back" size={24} color={colors.text} /></Pressable><Text style={styles.moduleTitle}>Buscador global</Text></View>
      <View style={{ paddingHorizontal: spacing.lg }}><Field label="Buscar" value={query} onChangeText={setQuery} placeholder="Tarea, trámite, nota..." /></View>
      <ScrollView contentContainerStyle={styles.scroll}>{results.map((item) => <Card key={item.id} style={styles.listCard}><View><Text style={styles.taskTitle}>{item.title}</Text><Text style={styles.taskMeta}>{item.kind}</Text></View></Card>)}</ScrollView>
    </View>
  );
}

function StatisticsModule({ onBack }: { onBack: () => void }) {
  const tasks = getTasks();
  const completed = tasks.filter((item) => item.status === 'completed').length;
  const overdue = tasks.filter((item) => item.status !== 'completed' && item.due_date && item.due_date < appDate()).length;
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.moduleHeader}><Pressable onPress={onBack}><Ionicons name="chevron-back" size={24} color={colors.text} /></Pressable><Text style={styles.moduleTitle}>Estadísticas</Text></View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.metricsGrid}>
          <Card style={styles.metric}><Text style={styles.metricNumber}>{completed}</Text><Text style={styles.metricLabel}>Completadas</Text></Card>
          <Card style={styles.metric}><Text style={styles.metricNumber}>{tasks.length - completed}</Text><Text style={styles.metricLabel}>Pendientes</Text></Card>
          <Card style={styles.metric}><Text style={styles.metricNumber}>{overdue}</Text><Text style={styles.metricLabel}>Vencidas</Text></Card>
        </View>
      </ScrollView>
    </View>
  );
}

function SettingsModule({ onBack }: { onBack: () => void }) {
  const [name, setName] = useState(getSetting('user_name'));
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.moduleHeader}><Pressable onPress={onBack}><Ionicons name="chevron-back" size={24} color={colors.text} /></Pressable><Text style={styles.moduleTitle}>Configuración</Text></View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card>
          <Field label="Nombre del usuario" value={name} onChangeText={setName} />
          <PrimaryButton label="Guardar preferencias" icon="save-outline" onPress={() => { setSetting('user_name', name.trim()); Alert.alert('Configuración', 'Preferencias guardadas.'); }} />
        </Card>
      </ScrollView>
    </View>
  );
}

function TrashModule({ onBack }: { onBack: () => void }) {
  const [trash, setTrash] = useState(getTrash());
  const refresh = () => setTrash(getTrash());
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.moduleHeader}><Pressable onPress={onBack}><Ionicons name="chevron-back" size={24} color={colors.text} /></Pressable><Text style={styles.moduleTitle}>Papelera</Text></View>
      <ScrollView contentContainerStyle={styles.scroll}>
        {trash.tasks.map((item) => <Card key={item.id} style={styles.listCard}><View style={{ flex: 1 }}><Text style={styles.taskTitle}>{item.title}</Text><Text style={styles.taskMeta}>Tarea eliminada</Text></View><Pressable onPress={() => { restoreTask(item.id); refresh(); }}><Ionicons name="refresh-outline" size={22} color={colors.success} /></Pressable></Card>)}
        {trash.tasks.length === 0 && trash.procedures.length === 0 && <Card style={styles.emptyCard}><Text style={styles.emptyTitle}>Papelera vacía</Text></Card>}
      </ScrollView>
    </View>
  );
}

function MoreScreen({ route }: any) {
  const [module, setModule] = useState<string | null>(route.params?.module ?? null);
  const modules = [
    ['Documentos', 'folder-open-outline', DocumentsModule],
    ['Notas', 'document-text-outline', NotesModule],
    ['Finanzas personales', 'wallet-outline', FinanceModule],
    ['Estadísticas', 'stats-chart-outline', StatisticsModule],
    ['Buscador', 'search-outline', SearchModule],
    ['Papelera', 'trash-outline', TrashModule],
    ['Configuración', 'settings-outline', SettingsModule],
  ] as const;
  if (module === 'Notas') return <NotesModule onBack={() => setModule(null)} />;
  if (module === 'Finanzas personales') return <FinanceModule onBack={() => setModule(null)} />;
  if (module === 'Documentos') return <DocumentsModule onBack={() => setModule(null)} />;
  if (module === 'Estadísticas') return <StatisticsModule onBack={() => setModule(null)} />;
  if (module === 'Buscador') return <SearchModule onBack={() => setModule(null)} />;
  if (module === 'Papelera') return <TrashModule onBack={() => setModule(null)} />;
  if (module === 'Configuración') return <SettingsModule onBack={() => setModule(null)} />;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.screenHeader}><Text style={styles.screenTitle}>Más</Text></View>
      <ScrollView contentContainerStyle={styles.scroll}>
        {modules.map(([label, icon]) => (
          <Pressable key={label} onPress={() => setModule(label)}><Card style={styles.menuRow}><View style={styles.cardIcon}><Ionicons name={icon as any} size={21} color={colors.primary} /></View><Text style={styles.menuLabel}>{label}</Text><Ionicons name="chevron-forward" size={18} color={colors.secondary} /></Card></Pressable>
        ))}
        <SectionTitle title="Herramientas" />
        <Pressable onPress={exportExcel}><Card style={styles.menuRow}><View style={styles.cardIcon}><Ionicons name="grid-outline" size={21} color={colors.success} /></View><Text style={styles.menuLabel}>Generar Excel</Text><Ionicons name="share-outline" size={18} color={colors.secondary} /></Card></Pressable>
        <Pressable onPress={createBackup}><Card style={styles.menuRow}><View style={styles.cardIcon}><Ionicons name="archive-outline" size={21} color={colors.warning} /></View><Text style={styles.menuLabel}>Crear copia de seguridad</Text><Ionicons name="share-outline" size={18} color={colors.secondary} /></Card></Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function TabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: styles.tabBar,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.secondary,
        tabBarLabelStyle: styles.tabLabel,
        tabBarIcon: ({ color, size, focused }) => {
          const icons: Record<string, [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]> = {
            Inicio: ['home-outline', 'home'],
            Agenda: ['calendar-outline', 'calendar'],
            Crear: ['add-circle', 'add-circle'],
            Trámites: ['briefcase-outline', 'briefcase'],
            'Más': ['menu-outline', 'menu'],
          };
          const pair = icons[route.name] ?? ['ellipse-outline', 'ellipse'];
          return <Ionicons name={focused ? pair[1] : pair[0]} size={route.name === 'Crear' ? 30 : size} color={route.name === 'Crear' ? colors.primary : color} />;
        },
      })}
    >
      <Tab.Screen name="Inicio" component={HomeScreen} />
      <Tab.Screen name="Agenda" component={AgendaScreen} />
      <Tab.Screen name="Crear" component={CreateScreen} />
      <Tab.Screen name="Trámites" component={ProceduresScreen} />
      <Tab.Screen name="Más" component={MoreScreen} />
      <Tab.Screen name="Tareas" component={TasksScreen} options={{ tabBarButton: () => null }} />
    </Tab.Navigator>
  );
}

export default function App() {
  useEffect(() => {
    initializeDatabase();
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Root" component={TabNavigator} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingHorizontal: spacing.lg, paddingBottom: 100 },
  tabBar: { height: 74, paddingTop: 8, paddingBottom: 10, backgroundColor: colors.surface, borderTopColor: colors.border, borderTopWidth: 1 },
  tabLabel: { fontSize: 11, fontWeight: '700' },
  homeHeader: { paddingTop: 14, paddingBottom: spacing.lg, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eyebrow: { color: colors.primary, fontSize: 12, fontWeight: '800', letterSpacing: 2, marginBottom: 4 },
  title: { color: colors.text, fontSize: 27, fontWeight: '800' },
  subtitle: { color: colors.secondary, marginTop: 4, textTransform: 'capitalize' },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.elevated, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  progressCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  progressCircle: { width: 68, height: 68, borderRadius: 34, borderWidth: 7, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  progressNumber: { color: colors.text, fontSize: 16, fontWeight: '800' },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  cardText: { color: colors.secondary, marginTop: 4 },
  link: { color: colors.primary, fontWeight: '700' },
  emptyCard: { alignItems: 'center', paddingVertical: 28, gap: 8 },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '800', marginTop: 4 },
  emptyText: { color: colors.secondary, textAlign: 'center', lineHeight: 20 },
  taskRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 14, paddingHorizontal: 14, marginBottom: 8, borderWidth: 1, borderColor: colors.border },
  taskDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary, marginRight: 12 },
  taskTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  taskMeta: { color: colors.secondary, fontSize: 12, marginTop: 3 },
  metricsGrid: { flexDirection: 'row', gap: 8 },
  metric: { flex: 1, minHeight: 112, alignItems: 'flex-start', justifyContent: 'space-between' },
  metricNumber: { color: colors.text, fontSize: 22, fontWeight: '800', marginTop: 8 },
  metricLabel: { color: colors.secondary, fontSize: 12 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quick: { width: '48.5%', height: 82, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 14, justifyContent: 'space-between' },
  quickText: { color: colors.text, fontWeight: '700' },
  screenHeader: { height: 68, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  screenTitle: { color: colors.text, fontSize: 28, fontWeight: '800' },
  headerButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  taskCard: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 16, paddingHorizontal: 14, marginBottom: 8, borderWidth: 1, borderColor: colors.border },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  checkDone: { backgroundColor: colors.primary },
  completedText: { textDecorationLine: 'line-through', color: colors.secondary },
  fieldLabel: { color: colors.secondary, fontSize: 13, marginBottom: 8 },
  priorityRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.lg },
  priorityChip: { height: 38, paddingHorizontal: 12, borderRadius: 19, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  priorityChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  priorityText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  dateHeading: { color: colors.primary, fontSize: 14, fontWeight: '800', marginTop: 16, marginBottom: 8, textTransform: 'uppercase' },
  agendaItem: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  timeBlock: { width: 72, marginRight: 12 },
  timeText: { color: colors.secondary, fontSize: 12 },
  listCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  cardIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.elevated, alignItems: 'center', justifyContent: 'center' },
  createGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: spacing.lg },
  createCard: { width: '48%', height: 150, backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 18, justifyContent: 'space-between' },
  createIcon: { width: 50, height: 50, borderRadius: 16, backgroundColor: colors.elevated, alignItems: 'center', justifyContent: 'center' },
  createLabel: { color: colors.text, fontSize: 16, fontWeight: '800' },
  moduleHeader: { height: 68, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  moduleTitle: { color: colors.text, fontSize: 21, fontWeight: '800', flex: 1, textAlign: 'center' },
  money: { color: colors.warning, fontSize: 16, fontWeight: '800' },
  documentActions: { flexDirection: 'row', gap: 8, paddingHorizontal: spacing.lg, marginBottom: spacing.sm },
  smallAction: { flex: 1, height: 64, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  smallActionText: { color: colors.text, fontWeight: '700' },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8, minHeight: 64 },
  menuLabel: { color: colors.text, fontSize: 16, fontWeight: '700', flex: 1 },
});
