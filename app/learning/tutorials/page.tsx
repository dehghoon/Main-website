import Link from 'next/link';
import {learningRobots} from '@/lib/learning/seo';
import type {Metadata} from 'next';
import {publishedTutorials} from '@/lib/workbooks/tutorials';
import {getWorkbook,workbookPath} from '@/lib/workbooks/catalog';
import styles from '../learning.module.css';
export const dynamic='force-dynamic';
export const metadata:Metadata={robots:learningRobots(),title:'Linkoteq Tutorials | Structural Engineering Excel Videos',description:'Explore published Linkoteq engineering workbook video tutorials and their corresponding calculation resources.',alternates:{canonical:'https://www.linkoteq.com/learning/tutorials'}};
export default async function TutorialsPage(){
 const tutorials=await publishedTutorials();
 return <main className={styles.page}><nav><Link href="/learning">Resources &amp; eLearning</Link></nav><header className={styles.hero}><h1>Linkoteq Tutorials</h1><p>Short engineering workbook tutorials and related calculation resources.</p></header>{tutorials.length===0?<p>No published tutorials yet.</p>:tutorials.map(t=><article key={t.id}><h2>{t.title}</h2><p><Link href={workbookPath(t.workbookId)}>{getWorkbook(t.workbookId)?.title}</Link></p><ul>{t.links.map(l=><li key={l.url}><a href={l.url} rel="noopener noreferrer" target="_blank">Watch on {l.platform}</a></li>)}</ul></article>)}</main>;
}
