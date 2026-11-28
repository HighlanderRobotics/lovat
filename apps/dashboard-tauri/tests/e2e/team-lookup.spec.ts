import {test,expect} from '@playwright/test';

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
 const source=page.getByLabel('Data source');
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
 await source.selectOption('form:observations');
 await expect(live.getByText('100%',{exact:true})).toBeVisible();
 await expect(live.getByText('50%',{exact:true})).toBeVisible();
 await page.getByRole('link',{name:/Which strengths stood out/}).click();
 await expect(live.getByRole('link',{name:/Qualification 3/})).toHaveCount(0);
 await page.getByRole('button',{name:'Back',exact:true}).click();
 await expect(source).toHaveValue('form:observations');
 await source.selectOption('practice');
 await expect(live.getByRole('img',{name:'Team 8033 robot'})).toHaveCount(0);
 await source.selectOption('form:observations');
 await expect(live.getByText('Driving',{exact:true})).toBeVisible();
 await expect(live.getByRole('progressbar')).toHaveCount(0);
 await source.selectOption('archive');
 await page.getByRole('button',{name:'Metrics',exact:true}).click();
 await expect(page.getByRole('link',{name:/Completed cycles/})).toBeVisible();
 await expect(page.getByRole('link',{name:/Recovery time/})).toHaveCount(0);
 await source.selectOption('regional');
 await page.getByRole('button',{name:'Breakdowns'}).click();
 await page.getByRole('link',{name:/Match consistency/}).click();
 await expect(page.getByRole('heading',{name:'Match consistency - 8033',exact:true})).toBeVisible();
 await page.getByRole('link',{name:/Qualification 1/}).click();
 await expect(live.getByText('Scouted by Jack S')).toBeVisible();
});

test('team lookup restores the overview scroll after a detail visit',async({page})=>{
 await page.setViewportSize({width:393,height:470});
 await page.goto('/dashboard/team-lookup');
 await page.getByLabel('Data source').selectOption('form:observations');
 const body=page.locator('.design-frame > .design-page .lookup-body');
 const notes=page.getByRole('link',{name:'Notes',exact:true});
 await notes.scrollIntoViewIfNeeded();
 await expect.poll(()=>body.evaluate(element=>element.scrollTop)).toBeGreaterThan(0);
 const scroll=await body.evaluate(element=>element.scrollTop);
 await notes.click();
 await expect(page.getByRole('heading',{name:'Notes',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Back',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Team Lookup'})).toBeVisible();
 await expect.poll(()=>body.evaluate(element=>element.scrollTop)).toBe(scroll);
});
