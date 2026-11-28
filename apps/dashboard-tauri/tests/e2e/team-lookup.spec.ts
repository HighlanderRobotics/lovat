import {test,expect,type Page} from '@playwright/test';

async function chooseSource(page:Page,name:RegExp){
 await page.getByRole('combobox',{name:/^Data source/}).click();
 await page.getByRole('option',{name}).click();
}

test('Home search opens the Teams search and filters the same team rows',async({page})=>{
 await page.goto('/dashboard/home');
 await page.getByRole('button',{name:'search',exact:true}).click();
 await expect(page).toHaveURL(/\/scouting\/rankings\/search$/);
 await page.getByRole('textbox',{name:'Search teams',exact:true}).fill('8033');
 await expect(page.getByRole('button',{name:/8033 - Highlander Robotics/})).toBeVisible();
 await expect(page.getByRole('button',{name:/114.*Eaglestrike/})).toBeHidden();
 await page.getByRole('button',{name:'Back',exact:true}).click();
 await expect(page).toHaveURL(/\/dashboard\/home$/);
});

test('team lookup keeps scope and form selection while opening scouting reports',async({page})=>{
 await page.goto('/dashboard/scouting/rankings');
 await page.getByRole('button',{name:/8033 - Highlander Robotics/}).click();
 const live=page.locator('.design-frame > .design-page');
 const source=page.getByRole('combobox',{name:/^Data source/});
 await expect(page.getByRole('heading',{name:'Team Lookup'})).toBeVisible();
 await expect(live.getByRole('img',{name:'Team 8033 robot'})).toBeVisible();
 await expect.poll(()=>live.getByRole('img',{name:'Team 8033 robot'}).evaluate(element=>(element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
 await page.getByRole('link',{name:/Recovery time.*Rank 1 of 4/}).click();
 await expect(page.getByRole('heading',{name:'Recovery - 8033',exact:true})).toBeVisible();
 await expect(live.locator('.summary [aria-label="Rank 1 of 4"]')).toBeVisible();
 await expect(live.getByRole('link',{name:/Qualification 3/})).toHaveCount(0);
 await live.locator('.chart').getByRole('link',{name:/Qualification 1/}).click();
 await expect(live.getByText('Scouted by Jack S')).toBeVisible();
 await page.getByRole('button',{name:'Back',exact:true}).click();
 await page.getByRole('button',{name:'Back',exact:true}).click();
 await chooseSource(page,/DCMP Pit Scouting/);
 await expect(live.getByText('100%',{exact:true})).toBeVisible();
 await expect(live.getByText('50%',{exact:true})).toBeVisible();
 await page.getByRole('link',{name:/Which strengths stood out/}).click();
 await expect(live.getByRole('link',{name:/Qualification 3/})).toHaveCount(0);
 await page.getByRole('button',{name:'Back',exact:true}).click();
 await expect(source).toContainText('DCMP Pit Scouting');
 await chooseSource(page,/Practice event/);
 await expect(live.getByRole('img',{name:'Team 8033 robot'})).toHaveCount(0);
 await chooseSource(page,/DCMP Pit Scouting/);
 await expect(live.getByText('Driving',{exact:true})).toBeVisible();
 await expect(live.getByRole('progressbar')).toHaveCount(0);
 await chooseSource(page,/2025 Archive/);
 await page.getByRole('button',{name:'Metrics',exact:true}).click();
 await expect(page.getByRole('link',{name:/Completed cycles/})).toBeVisible();
 await expect(page.getByRole('link',{name:/Recovery time/})).toHaveCount(0);
 await chooseSource(page,/Lovat Match Scouting/);
 await page.getByRole('button',{name:'Breakdowns'}).click();
 await expect(page.getByRole('link',{name:/Match consistency/})).toHaveCount(0);
 await page.getByRole('link',{name:/^Roles$/}).click();
 await expect(page.getByRole('heading',{name:'Roles - 8033',exact:true})).toBeVisible();
 await page.getByRole('link',{name:/Qualification 1/}).click();
 await expect(live.getByText('Scouted by Jack S')).toBeVisible();
});

test('team lookup restores the overview scroll after a detail visit',async({page})=>{
 await page.setViewportSize({width:393,height:470});
 await page.goto('/dashboard/team-lookup');
 await chooseSource(page,/DCMP Pit Scouting/);
 const body=page.locator('.design-frame > .design-page .lookup-body');
 const question=page.getByRole('link',{name:/Which strengths stood out/});
 await question.scrollIntoViewIfNeeded();
 await expect.poll(()=>body.evaluate(element=>element.scrollTop)).toBeGreaterThan(0);
 const scroll=await body.evaluate(element=>element.scrollTop);
 await question.click();
 await expect(page.getByRole('heading',{name:'Which strengths stood out?',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Back',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Team Lookup'})).toBeVisible();
 await expect.poll(()=>body.evaluate(element=>element.scrollTop)).toBe(scroll);
});

test('overview tabs retain their DOM and Notes switches answers in place',async({page})=>{
 await page.goto('/dashboard/team-lookup');
 const tile=page.getByRole('link',{name:/^Total, /});
 await tile.evaluate(element=>element.setAttribute('data-test-mount','original'));
 const url=page.url();
 await page.getByRole('button',{name:'Notes',exact:true}).click();
 const notes=page.getByRole('group',{name:'Notes',exact:true});
 await expect(notes).toContainText('Maintained a steady pace.');
 await notes.getByRole('button',{name:'Next note'}).click();
 await expect(notes).toContainText('Recovered quickly after contact.');
 await expect(page).toHaveURL(url);
 await page.getByRole('button',{name:'Metrics',exact:true}).click();
 await expect(tile).toHaveAttribute('data-test-mount','original');
 await page.getByRole('button',{name:'Notes',exact:true}).click();
 await expect(notes).toContainText('Recovered quickly after contact.');
 await notes.getByRole('button',{name:'Previous note'}).click();
 await expect(notes).toContainText('Maintained a steady pace.');
 await expect(page).toHaveURL(url);
});

test('metric tabs change in place and Back returns to the last selected metric',async({page})=>{
 await page.goto('/dashboard/team-lookup');
 await page.getByRole('link',{name:/^Total, /}).click();
 const chart=page.locator('.design-frame > .design-page .chart');
 await chart.evaluate(element=>element.setAttribute('data-test-mount','original'));
 await page.getByRole('button',{name:'Auto',exact:true}).click();
 await expect(page).toHaveURL(/item=autoPoints$/);
 await expect(page.getByRole('button',{name:'Auto',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(chart).toHaveAttribute('data-test-mount','original');
 await chart.getByRole('link',{name:/Qualification 1/}).click();
 await page.getByRole('button',{name:'Back',exact:true}).click();
 await expect(page.getByRole('button',{name:'Auto',exact:true})).toHaveAttribute('aria-pressed','true');
});
