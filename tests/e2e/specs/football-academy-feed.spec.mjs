import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';

test('Sport : matchs académie programmés, directs et terminés, fiche cliquable', async ({ page }) => {
 await page.route('**/academy-feed-fixture', route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="fr"><meta charset="utf-8"><main id="feed"></main></html>'}));
 await page.goto('/academy-feed-fixture');
 for(const name of ['clubs-dom','clubs-contract','football-clock','football-match-detail','football-academy-feed']){
  await page.addScriptTag({path:fileURLToPath(new URL('../../../assets/sport/'+name+'.js',import.meta.url))});
 }
 await page.evaluate(()=>{
  const club={id:'academy-1',nom:'Koki Academy',discipline:'Football'};
  const base={categorie:'U23',competition:'Amical',domicile:'Koki',date_match:'2026-12-21T13:50:00Z',lieu:'Koki'};
  const matches=[
   {...base,id:'live',exterieur:'ASC Peñc',statut:'En direct',score_domicile:1,score_exterieur:0,clock:{phase:1,half:45,extra:0,elapsed:120,state:'running',added:0}},
   {...base,id:'next',exterieur:'ASC Nord',statut:'À venir',score_domicile:null,score_exterieur:null},
   {...base,id:'done',exterieur:'ASC Sud',statut:'Terminé',score_domicile:2,score_exterieur:1}];
  window.KokiClubsAPI={async lecture(command,input){
   if(command==='clubs')return [club];
   if(command==='football_live'&&input.id===club.id)return matches;
   if(command==='football_match_detail'&&input.club_id===club.id)return {match:matches.find(m=>m.id===input.match_id),events:[{type:'but',minute:2,name:'Joueur autorisé'}]};
   throw Error('Commande inattendue');
  }};
  window.KokiAcademyMatches.mount(document.getElementById('feed'),'all');
 });
 await expect(page.getByRole('heading',{name:'Matchs programmés',exact:false})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Résultats',exact:false})).toBeVisible();
 const live=page.getByRole('button',{name:'Voir le match Koki contre ASC Peñc, En direct'});
 await expect(live).toBeVisible();
 await expect(live.locator('.kc-foot-clock')).toContainText('1re mi-temps');
 await expect(live.locator('.kc-live-badge')).toHaveText('En direct');
 await expect(page.getByRole('button',{name:'Voir le match Koki contre ASC Nord, À venir'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Voir le match Koki contre ASC Sud, Terminé'})).toBeVisible();
 await live.click();
 const fiche=page.getByRole('dialog',{name:'Informations du match'});
 await expect(fiche).toBeVisible();
 await expect(fiche.getByText('Joueur autorisé',{exact:false})).toBeVisible();
 await fiche.getByRole('button',{name:'Retour',exact:false}).click();
 await expect(fiche).not.toBeVisible();
});
