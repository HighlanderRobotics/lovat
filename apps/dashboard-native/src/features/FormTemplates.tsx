import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Button, Message, Page, Row, Search, colors, styles } from '../components/ui';
import { workspace } from '../lib/api';
import { useLoad } from '../lib/load';
import { targets, type FormTarget, type Question, type Template } from './form-model';

const questionIcons = {
  Rating: require('../../assets/question-rating.svg'),
  Photo: require('../../assets/question-photo.svg'),
  'Single select': require('../../assets/question-single-select.svg'),
  'Multiple Select': require('../../assets/question-multi-select.svg'),
  'Short Answer Text': require('../../assets/question-short-answer.svg'),
};

export function QuestionCard({ question, onPress }: { question: Question; onPress?: () => void }) {
  const icon = question.kind && questionIcons[question.kind];
  const type = question.kind === 'Rating' ? 'Rating ' + question.minimum + '–' + question.maximum : question.kind;
  return <Pressable accessibilityRole={onPress ? 'button' : undefined} onPress={onPress} disabled={!onPress}
    style={[styles.card, { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 12, alignItems: 'flex-start', minHeight: 72 }]}>
    {icon && <Image accessible={false} source={icon} style={{ width: 24, height: 24 }} contentFit="contain" />}
    <View style={styles.flexText}>
      <Text style={styles.text}>{question.title}</Text>
      <Text style={styles.caption}>{type + (question.required ? '' : ' · Optional')}</Text>
    </View>
  </Pressable>;
}

export function RadioCard({ title, detail, selected, onPress }: { title: string; detail: string; selected: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="radio" accessibilityState={{ selected }} onPress={onPress}
    style={[styles.card, { flexDirection: 'row', gap: 12, padding: 15, borderRadius: 12, minHeight: 72,
      borderColor: selected ? colors.accent : colors.border, backgroundColor: selected ? '#34313d' : '#252525' }]}>
    <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: selected ? 6 : 1, marginTop: 1, borderColor: selected ? colors.accent : '#858585' }} />
    <View style={styles.flexText}>
      <Text style={styles.text}>{title}</Text>
      <Text style={styles.caption}>{detail}</Text>
    </View>
  </Pressable>;
}

export function TemplatePicker({ initialTarget, close, select }: {
  initialTarget: FormTarget; close: () => void; select: (template: Template) => void;
}) {
  const catalog = useLoad('form-templates', signal => workspace<Template>('templates', signal));
  const [filter, setFilter] = useState(initialTarget);
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState<Template>();
  const [chosen, setChosen] = useState<Template>();
  const choices = catalog.data?.map(item => item.value).filter(template => template.target === filter &&
    (template.name + ' ' + template.creator).toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  const back = () => preview ? setPreview(undefined) : close();
  return <Modal visible animationType="slide" onRequestClose={back}>
    <SafeAreaView style={styles.fill}>
      {preview ? <Page title={preview.name + ' - By ' + preview.creator} back={back}
        footer={<View style={styles.flexText}><Button label="Use template" onPress={() => select(preview)} /></View>}>
        {preview.questions.map(question => <QuestionCard key={question.id} question={question} />)}
      </Page> : <Page title="Choose a template" back={close}
        footer={<View style={styles.flexText}><Button label="Use template" disabled={!chosen || chosen.target !== filter} onPress={() => { if (chosen) select(chosen); }} /></View>}>
        <Search value={query} onChange={setQuery} placeholder="Search templates" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
          {(Object.keys(targets) as FormTarget[]).map(target => <Pressable key={target} accessibilityRole="tab"
            accessibilityState={{ selected: filter === target }} onPress={() => setFilter(target)}
            style={[styles.card, { backgroundColor: filter === target ? '#413669' : colors.panel }]}>
            <Text style={styles.caption}>{filter === target ? '✓ ' : ''}{targets[target].short}</Text>
          </Pressable>)}
        </View>
        <Message {...catalog} retry={catalog.reload} empty={catalog.data && !choices.length ? 'No templates found' : undefined} />
        {choices.map(template => <Row key={template.id} title={template.name} subtitle={'Created by ' + template.creator + ' · ' + targets[template.target].short}
          card={chosen?.id === template.id} onPress={() => { setChosen(template); setPreview(template); }} />)}
      </Page>}
    </SafeAreaView>
  </Modal>;
}
