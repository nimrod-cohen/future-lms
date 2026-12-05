console.log('school.js loaded');

const callServer = async params => {
  try {
    let result = await JSUtils.fetch(window.school_info.ajax_url, params);
    if (result.error) throw new Error(result.error);
    return result;
  } catch (ex) {
    remodaler.show({
      title: 'שגיאה',
      message: 'המערכת נכשלה בקריאה לשרת, אנא התנתק והתחבר מחדש',
      type: remodaler.types.ALERT,
      confirmText: 'התנתק',
      confirm: () => {
        // /login alone sends a signed-in student straight back into the site,
        // still signed in. Go through the real logout, which lands on /login.
        document.location.href = window.school_info.logout_url || '/login';
      }
    });
  }
};

class Lobby {
  init = async () => {
    const coursePage = document.querySelector('.school-container.lobby');
    if (!coursePage) return;

    //documenting script params
    const url = new URL(_currentScript.getAttribute('src'));
    const scriptParams = Object.fromEntries(url.searchParams);
    console.log('lobby initializing', scriptParams);

    this.state = StateManagerFactory();

    let courseId = coursePage.getAttribute('course-id');

    let forms = document.querySelectorAll('.course-entry-form');

    forms.forEach(form => {
      let lesson = form.querySelector("input[name='lesson_id']");

      let progress = localStorage.getItem('course_progress');

      if (!progress) return;

      progress = JSON.parse(progress);

      if (!progress[courseId]) return;

      lesson.value = progress[courseId];
    });

    let progress = localStorage.getItem('course_progress');

    if (!progress) progress = {};
    else progress = JSON.parse(progress);

    progress[courseId] = coursePage.getAttribute('lesson-id');
    localStorage.setItem('course_progress', JSON.stringify(progress));

    this.loadProgress();

    this.markClippedDescriptions();
    window.addEventListener('resize', this.markClippedDescriptions);
    document.fonts?.ready.then(this.markClippedDescriptions);
  };

  // The three dots open the whole description, so they show only on a card
  // whose description doesn't fit its four lines.
  markClippedDescriptions = () => {
    document.querySelectorAll('.course-card .course-short-desc').forEach(desc => {
      const dots = desc.parentElement.querySelector('.read-more-indicator');
      if (!dots) return;
      // While the full text is open the box isn't its resting size: leave it.
      if (desc.matches(':hover') || dots.matches(':hover')) return;
      dots.classList.toggle('clipped', desc.scrollHeight > desc.clientHeight + 1);
    });
  };

  loadProgress = async () => {
    var progress = await callServer({
      action: 'get_student_progress'
    });
    this.state.set('student-progress', progress);

    let courseBtns = document.querySelectorAll(`.course-card.active-course .course-progress-bar`);
    courseBtns.forEach(btn => btn.classList.add('hidden'));

    Object.keys(progress.progress).forEach(courseId => {
      if (!progress.course_tree[courseId]) return;

      let total = Math.min(100, progress.progress[courseId].percent);

      let prog = document.querySelector(
        `.my-courses .course-card[data-course-id='${courseId}'] .course-progress-bar`
      );
      if (prog) {
        prog.classList.remove('hidden');
        // A line of text over a thin bar, rather than the text inside a
        // thick one — the green fill made the sentence hard to read.
        const label = total === 0 ? 'טרם התחלת את הקורס' : `סיימת בהצלחה כבר ${total.toFixed(0)}% מהקורס`;
        prog.classList.toggle('done', total >= 100);
        prog.innerHTML = `<span class="progress-label">${label}</span>
          <span class="progress-track"><span class="progress-fill" style="width:${total}%"></span></span>`;
      }
    });

    console.log('progress is ', progress);
  };
}

class Classroom {
  state = null;

  //call only once
  init = async () => {
    let coursePage = document.querySelector('.school-container.classroom');
    if (!coursePage) return;

    console.log('classroom initializing');
    this.state = StateManagerFactory();

    this.state.set('coursePage', coursePage);

    let classId = parseInt(coursePage.getAttribute('class-id'));
    this.state.set('classId', classId);
    let courseId = parseInt(coursePage.getAttribute('course-id'));
    this.state.set('courseId', courseId);

    const lessonId = this.determineInitialLesson();
    this.state.set('lesson', { id: lessonId });

    let sidebar = coursePage.querySelector('.school-sidebar');
    this.state.set('sidebar', sidebar);

    // Show fallback buttons if loading takes too long
    setTimeout(() => {
      const fallback = document.getElementById('classroom-loader-fallback');
      if (fallback) fallback.classList.add('show');
    }, 10000);

    const autoAdvance = localStorage.getItem('auto_advance_videos') === 'true';
    this.state.set('auto-advance', autoAdvance);
    const autoplayIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon><line x1="19" y1="3" x2="19" y2="21"></line></svg>`;
    const exitIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>`;

    new Dropdown(
      '.course-options',
      [
        {
          text: () => {
            let autoAdvance = this.state.get('auto-advance');
            return `${autoplayIcon}${autoAdvance ? '✔️ ' : ''}ניגון סרטונים אוטומטי`;
          },
          action: () => {
            let autoAdvance = this.state.get('auto-advance');
            this.state.set('auto-advance', !autoAdvance);
            localStorage.setItem('auto_advance_videos', !autoAdvance);
            return false;
          }
        },
        {
          text: () => `${exitIcon}חזרה לאיזור תלמידים`,
          action: () => {
            document.location.href = '/lobby';
          }
        }
      ],
      { class: 'rtl' }
    );

    let navs = document.querySelectorAll('.lesson-materials-nav li[tab-id]');
    navs.forEach(nav => {
      nav.addEventListener('click', e => {
        // Picking a tab while the text is folded away means you want to read
        // it, so open it rather than switching a tab nobody can see.
        if (this.state.get('layout') === 'video') this.setLayout('split');
        this.state.set('tab', e.target.getAttribute('tab-id'));
      });
    });

    // Delegated handler: covers the static floating button under the video
    // AND the inline `דלג` button that showSidebar injects per lesson row.
    // (Delegation is required for the sidebar buttons because those rows are
    // built after init runs.) Bubbling will also hit the per-row click
    // handler attached in showSidebar — changeLesson bails out when the
    // click was on .skip-lesson so we don't navigate AND skip.
    JSUtils.addGlobalEventListener(coursePage, '.skip-lesson', 'click', e =>
      this.skipLesson(!!e?.target?.closest?.('.skip-lesson-floating'))
    );

    // Chips under the video, the end-of-video card and the sidebar's video
    // rows all switch video the same way. All three are re-rendered, hence
    // delegated.
    JSUtils.addGlobalEventListener(coursePage, '[data-video]', 'click', e => {
      const el = e.target.closest('[data-video]');
      if (el.classList.contains('video-end-next')) this.state.set('auto-advancing', true);
      this.goToVideo(parseInt(el.dataset.video));
      this.toggleMobileSidebar(false);
    });

    coursePage.querySelectorAll('.layout-option').forEach(option =>
      option.addEventListener('click', () => {
        this.setLayout(option.dataset.layout);
        this.toggleLayoutMenu(false);
      })
    );
    coursePage.querySelector('.layout-current')?.addEventListener('click', e => {
      e.stopPropagation();
      this.toggleLayoutMenu();
    });
    document.addEventListener('click', e => {
      if (!e.target.closest('.layout-toggle')) this.toggleLayoutMenu(false);
    });
    document.addEventListener('keydown', e => e.key === 'Escape' && this.toggleLayoutMenu(false));
    window.addEventListener('resize', () => this.toggleLayoutMenu(false));
    this.watchLayoutSwitch();
    document.querySelectorAll('.nav-lessons').forEach(nav =>
      nav.addEventListener('click', () => {
        this.toggleMobileSidebar(true);
      })
    );

    coursePage.querySelector('.close-sidebar').addEventListener('click', () => this.toggleMobileSidebar(false));


    //listen to student note changes
    JSUtils.addGlobalEventListener(coursePage, '.student-notes', 'input', e => {
      let notesTimer = this.state.get('notes-timer');
      if (notesTimer) clearTimeout(notesTimer);
      notesTimer = setTimeout(() => {
        const notes = e.target.innerText;

        //updating local data store
        let lesson = this.state.get('lesson') || {};
        lesson.studentNotes = notes;
        this.state.set('lesson', lesson);

        //do save only after a split of a second without change, to save on server calls.
        callServer({
          action: 'set_student_notes',
          lesson_id: lesson.id,
          notes: notes
        });
      }, 500);
      this.state.set('notes-timer', notesTimer);
    });

    //add listeners
    this.state.listen('tab', this.showLessonTab);
    this.state.listen('layout', this.applyLayout);
    this.state.listen('curr-video', this.loadCurrentVideo);
    this.state.listen('lesson', async (val, old) => {
      if (val.id !== old.id) {
        this.lastProgressCall = null;
        await this.loadLesson();
        this.showLessonTab('content');
      }
    });

    // Delegated because the quiz body is re-rendered on every state change
    // (answering, submitting, resetting).
    JSUtils.addGlobalEventListener(coursePage, '.quiz-submit', 'click', () => this.submitQuiz());
    JSUtils.addGlobalEventListener(coursePage, '.quiz-reset', 'click', () => this.resetQuiz());
    JSUtils.addGlobalEventListener(coursePage, '.quiz-next-lesson', 'click', () =>
      this.openLesson(this.nextLessonAfterQuiz(this.state.get('quiz')?.module_id))
    );
    JSUtils.addGlobalEventListener(coursePage, '.quiz-answer input[type="radio"]', 'change', e =>
      this.recordQuizAnswer(e.target)
    );

    await this.loadLessons();
    await this.loadQuizzes();
    this.state.listen('student-progress', this.showSidebar);
    this.state.listen('student-progress', this.renderParts);
    await this.loadProgress(); //need lesson data

    let selected = coursePage.querySelector('.sidebar-lesson.selected');
    if (selected) {
      selected.closest('.sidebar-module').classList.add('open');
      selected.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    window.scrollTo(0, 0);

    await this.loadLesson();

    // Dismiss loading overlay
    const loader = document.getElementById('classroom-loader');
    if (loader) {
      loader.classList.add('hidden');
      setTimeout(() => loader.remove(), 300);
    }
  };

  /**
   * How the lesson pane is split, as one of three states rather than two
   * independent folds — two toggles could put the page into a fourth state
   * with both panes folded and nothing on screen.
   *
   *   video — the video takes the pane, the tabs row stays for getting back
   *   split — the default
   *   text  — the text takes the pane, no video
   */
  setLayout = mode => {
    this.state.set('layout', mode);
  };

  goToVideo = index => {
    const lesson = this.state.get('lesson');
    if (!(index >= 0 && index < (lesson.videos?.length || 0))) return;
    this.state.set('curr-video', index);
  };

  // --- Lessons with several videos ----------------------------------------

  videoPercent = (lessonId, videoId) =>
    this.state.get('student-progress')?.course_progress?.[lessonId]?.[videoId]?.percent || 0;

  videoStateText = (percent, isCurrent) => {
    if (isCurrent) return 'מתנגן';
    if (percent >= 95) return 'נצפה ✓';
    return percent > 0 ? `נצפה ${percent}%` : 'טרם נצפה';
  };

  formatDuration = seconds => {
    seconds = parseInt(seconds) || 0;
    if (!seconds) return '';
    const pad = n => String(n).padStart(2, '0');
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return h ? `${h}:${pad(m)}:${pad(seconds % 60)}` : `${m}:${pad(seconds % 60)}`;
  };

  /**
   * The first video after the one playing that isn't seen yet (same 80% the
   * sequential gate uses), or -1. "Next lesson" leads here first, so a student
   * can't walk past the rest of a lesson without noticing it.
   */
  nextVideoToWatch = lesson => {
    const current = this.state.get('curr-video') || 0;
    return (lesson.videos || []).findIndex(
      (video, i) => i > current && this.videoPercent(lesson.id, video.video_id) < 80
    );
  };

  /**
   * Everything that says "this lesson has N videos and you are on this one":
   * the chips under the video, the current row in the sidebar and the
   * floating button's label. Runs on every video change and
   * every progress update.
   */
  renderParts = () => {
    const coursePage = this.state.get('coursePage');
    const lesson = this.state.get('lesson') || {};
    const current = this.state.get('curr-video') || 0;
    const videos = lesson.videos || [];
    const multi = videos.length > 1;

    coursePage.querySelector('.lesson').classList.toggle('multi-video', multi);

    const strip = coursePage.querySelector('.lesson-parts');
    strip.classList.toggle('hidden', !multi);
    strip.innerHTML = !multi
      ? ''
      : videos
          .map((video, i) => {
            const percent = this.videoPercent(lesson.id, video.video_id);
            const meta = [this.formatDuration(video.video_duration), this.videoStateText(percent, i === current)]
              .filter(Boolean)
              .join(' · ');
            return `<button type="button" class="lesson-part${i === current ? ' current' : ''}" data-video="${i}">
              <span class="part-name">סרטון ${i + 1}</span>
              <span class="part-meta">${meta}</span>
              <span class="part-bar" style="width:${percent}%"></span>
            </button>`;
          })
          .join('');

    this.state
      .get('sidebar')
      ?.querySelectorAll(`.sidebar-lesson-videos[lesson-id='${lesson.id}'] .sidebar-video`)
      .forEach((row, i) => row.classList.toggle('current', i === current));

    this.updatePartsFade();
    this.updateSkipButton();
  };

  /**
   * More chips than fit (a phone, four videos) scroll sideways. The strip
   * fades out on whichever side still has chips off screen, as the hint that
   * there is more — the school hides scrollbars, so nothing else says so.
   */
  updatePartsFade = () => {
    const strip = this.state.get('coursePage').querySelector('.lesson-parts');
    const max = strip.scrollWidth - strip.clientWidth;
    const pos = Math.abs(strip.scrollLeft);
    // Scrolling starts at the right edge in RTL and at the left one in LTR.
    const rtl = getComputedStyle(strip).direction === 'rtl';
    const moreAhead = pos < max - 1;
    const moreBehind = pos > 1;
    // On the strip for the fade, on its wrapper for the arrows.
    [strip, strip.parentElement].forEach(el => {
      el.classList.toggle('fade-left', rtl ? moreAhead : moreBehind);
      el.classList.toggle('fade-right', rtl ? moreBehind : moreAhead);
    });
  };

  // The floating (mobile) button shows on every lesson the sequential lock
  // applies to. While a later video of the lesson is unseen it leads there.
  // Once the lesson is seen there's nothing to skip, so it just reads "next
  // lesson" (skipLesson then only navigates). The sidebar rows carry their
  // own skip button, which canSkip leaves off seen lessons.
  updateSkipButton = () => {
    const lesson = this.state.get('lesson') || {};
    const lockedCourse = !!(lesson.sequential && lesson.count_progress);
    const nextVideo = this.nextVideoToWatch(lesson);
    let text = this.canSkip(lesson) ? 'דלג לשיעור הבא' : 'לשיעור הבא';
    if (nextVideo > -1) text = `לסרטון הבא (${nextVideo + 1}/${lesson.videos.length})`;

    this.state
      .get('coursePage')
      .querySelectorAll('.skip-lesson-floating')
      .forEach(btn => {
        btn.classList.toggle('hidden', !lockedCourse);
        btn.textContent = text;
      });
  };

  showVideoEndCard = next => {
    const lesson = this.state.get('lesson');
    const vc = this.state.get('coursePage').querySelector('.video-container');
    vc.querySelector('.video-end-card')?.remove();
    vc.insertAdjacentHTML(
      'beforeend',
      `<div class="video-end-card">
        <span>סיימת את סרטון ${next} מתוך ${lesson.videos.length}</span>
        <strong>השיעור ממשיך בסרטון ${next + 1}</strong>
        <button type="button" class="video-end-next" data-video="${next}">המשך לסרטון ${next + 1}</button>
      </div>`
    );
  };

  applyLayout = mode => {
    const coursePage = this.state.get('coursePage');
    const lesson = coursePage.querySelector('.lesson');

    lesson.classList.toggle('no-materials', mode === 'video');
    lesson.classList.toggle('no-videos', mode === 'text');

    let selected = null;
    coursePage.querySelectorAll('.layout-option').forEach(option => {
      const isCurrent = option.dataset.layout === mode;
      option.classList.toggle('selected', isCurrent);
      if (isCurrent) selected = option;
    });

    this.moveLayoutThumb(selected);

    const currentIcon = coursePage.querySelector('.layout-current-icon');
    const icon = selected?.querySelector('svg');
    if (currentIcon && icon) currentIcon.replaceChildren(icon.cloneNode(true));
  };

  /**
   * The phone dropdown for the layout switch. Its menu is position:fixed so the
   * scrolling materials pane can't clip it, which means placing it here: under
   * the button, or above it when there's no room below (video-only mode puts
   * the button at the bottom of the screen).
   */
  toggleLayoutMenu = force => {
    const toggle = this.state.get('coursePage')?.querySelector('.layout-toggle');
    const button = toggle?.querySelector('.layout-current');
    const menu = toggle?.querySelector('.layout-options');
    if (!menu) return;

    const open = toggle.classList.toggle('open', force ?? !toggle.classList.contains('open'));
    button.setAttribute('aria-expanded', open);
    if (!open) return;

    const box = button.getBoundingClientRect();
    const height = menu.offsetHeight;
    const below = box.bottom + 4;
    const top = below + height > window.innerHeight ? box.top - height - 4 : below;
    const left = Math.min(box.left, window.innerWidth - menu.offsetWidth - 8);
    menu.style.setProperty('--menu-top', `${Math.max(top, 8)}px`);
    menu.style.setProperty('--menu-left', `${Math.max(left, 8)}px`);
  };

  /**
   * Opens the video with captions in the school's language when it has them —
   * an uploaded track first, otherwise Vimeo's auto-generated one
   * (<lang>-x-autogen). The language comes from the site (school_info), since
   * the same plugin serves schools in different languages.
   *
   * Only that language is ever switched on. On a Hebrew school some lessons
   * carry only English auto-captions because Vimeo misheard the Hebrew, and
   * those read as nonsense — while on an English school the very same kind of
   * track is exactly right. Matching the school's language gets both cases
   * right without a special case for either. A student can still turn any
   * track on or off from the player.
   *
   * Captions are a nicety, so a failure here must never interfere with
   * playback — hence the swallowed error.
   */
  enableDefaultCaptions = async player => {
    const wanted = (window.school_info?.caption_language || '').toLowerCase();
    if (!wanted) return;

    // Hebrew has two codes in the wild; "iw" is the legacy one.
    const codes = wanted === 'he' || wanted === 'iw' ? ['he', 'iw'] : [wanted];
    const inLanguage = t => codes.includes(t.language.toLowerCase().split('-')[0]);

    try {
      await player.ready();
      const tracks = await player.getTextTracks();
      const track =
        tracks.find(t => inLanguage(t) && !/autogen/i.test(t.language)) ||
        tracks.find(t => inLanguage(t));

      if (track) await player.enableTextTrack(track.language, track.kind);
    } catch (e) {}
  };

  /**
   * Slides the switch's thumb onto the chosen segment. Measured from the
   * segment's own box rather than computed from an index, so the segments do
   * not have to be equal widths and RTL needs no special case.
   *
   * On the first paint the control can still be unlaid-out (zero width), so
   * that case is retried on the next frame and lands without animating.
   */
  /**
   * The switch turns from a row into a column at the phone breakpoint, and the
   * thumb is placed in pixels — so it has to be put back whenever the control's
   * own box changes, not only when the layout state does. Without this the
   * highlight is left behind at the old coordinates as the window is resized
   * across the breakpoint.
   */
  /**
   * The pill behind the open tab is one element that slides between the tabs,
   * like the layout switch's thumb. Measured from the rendered boxes, so it
   * works in either text direction.
   */
  moveTabIndicator = (animate = true) => {
    const nav = this.state.get('coursePage').querySelector('.lesson-materials-nav');
    const indicator = nav?.querySelector('.tab-indicator');
    const selected = nav?.querySelector('li[tab-id].selected');
    if (!indicator || !selected?.offsetWidth) return;

    // Slide only on a deliberate change of tab; a first paint or a resize
    // just puts the pill where it belongs.
    if (!animate || !indicator.style.getPropertyValue('--tab-w')) {
      indicator.style.transition = 'none';
      requestAnimationFrame(() => (indicator.style.transition = ''));
    }

    const frame = nav.getBoundingClientRect();
    const box = selected.getBoundingClientRect();
    indicator.style.setProperty('--tab-w', `${box.width}px`);
    indicator.style.setProperty('--tab-h', `${box.height}px`);
    indicator.style.setProperty('--tab-x', `${box.left - frame.left}px`);
    indicator.style.setProperty('--tab-y', `${box.top - frame.top}px`);

    // The grey track behind the tabs runs from the first tab to the last.
    const tabs = [...nav.querySelectorAll('li[tab-id]')].map(tab => tab.getBoundingClientRect());
    const left = Math.min(...tabs.map(t => t.left));
    nav.style.setProperty('--track-x', `${left - frame.left}px`);
    nav.style.setProperty('--track-w', `${Math.max(...tabs.map(t => t.right)) - left}px`);
  };

  watchLayoutSwitch = () => {
    const toggle = this.state.get('coursePage').querySelector('.layout-toggle');
    if (!toggle || typeof ResizeObserver === 'undefined') return;

    const strip = toggle.closest('.lesson').querySelector('.lesson-parts');
    strip.addEventListener('scroll', this.updatePartsFade, { passive: true });
    strip.parentElement.querySelectorAll('.parts-arrow').forEach(arrow =>
      arrow.addEventListener('click', () =>
        strip.scrollBy({ left: parseInt(arrow.dataset.scroll) * 160, behavior: 'smooth' })
      )
    );
    new ResizeObserver(this.updatePartsFade).observe(strip);

    // Tabs move when the bar resizes or its font arrives.
    new ResizeObserver(() => this.moveTabIndicator(false)).observe(toggle.closest('.lesson-materials-nav'));

    new ResizeObserver(() =>
      this.moveLayoutThumb(toggle.querySelector('.layout-option.selected'), false)
    ).observe(toggle);
  };

  moveLayoutThumb = (selected, animate = true) => {
    if (!selected) return;

    const toggle = selected.closest('.layout-toggle');
    const thumb = toggle?.querySelector('.layout-thumb');
    if (!thumb) return;

    if (!selected.offsetWidth) {
      requestAnimationFrame(() => this.moveLayoutThumb(selected, animate));
      return;
    }

    // Sliding is for a deliberate switch of layout. A first paint, or a window
    // being dragged, should just put the highlight where it belongs.
    if (!animate || !thumb.style.getPropertyValue('--thumb-w')) {
      thumb.style.transition = 'none';
      requestAnimationFrame(() => (thumb.style.transition = ''));
    }

    // Measured from the rendered boxes rather than offsetLeft/offsetTop, which
    // are relative to the offsetParent's inner border edge and left the
    // highlight a pixel off the segment. The thumb is positioned from the
    // padding box, so the frame's own borders come off the offset — read as
    // computed widths, since clientLeft/clientTop are integer-rounded and also
    // carry the scrollbar.
    const frame = toggle.getBoundingClientRect();
    const box = selected.getBoundingClientRect();
    const style = getComputedStyle(toggle);
    const borderLeft = parseFloat(style.borderLeftWidth) || 0;
    const borderTop = parseFloat(style.borderTopWidth) || 0;

    thumb.style.setProperty('--thumb-w', `${box.width}px`);
    thumb.style.setProperty('--thumb-h', `${box.height}px`);
    thumb.style.setProperty('--thumb-x', `${box.left - frame.left - borderLeft}px`);
    thumb.style.setProperty('--thumb-y', `${box.top - frame.top - borderTop}px`);
  };

  loadProgress = async () => {
    let progress = await callServer({
      action: 'get_student_progress',
      course_id: this.state.get('courseId')
    });
    this.state.set('student-progress', progress);
    console.log('progress is ', progress);
  };

  loadLesson = async () => {
    let coursePage = this.state.get('coursePage');
    let lesson = this.state.get('lesson');

    //loading a lesson always leaves the quiz view
    this.setQuizMode(false);

    let courseData = this.state.get('course-data');
    let idx = courseData.findIndex(ld => ld.id === lesson.id);

    //in case the course doesn't contain the saved lesson (removed lesson), we loose the progress.
    if (idx === -1) {
      this.state.set('lesson', { id: courseData[0].id });
      return;
    }

    // Defensive: if the requested lesson is locked (e.g. a stale
    // localStorage value pointing at a now-gated lesson, or a returning
    // student in a course that became sequential after their last visit),
    // bounce them to the open gate lesson instead. Without this, the
    // server-side get_lesson_content refuses to serve and the auto-save in
    // loadCurrentVideo would attempt to mark the locked text lesson 100%,
    // re-unlocking everything via implicit-completion.
    if (courseData[idx].open === false) {
      const gate = courseData.find(l => l.open === true && l.count_progress);
      const fallback = gate?.id ?? courseData[0].id;
      console.log(`lesson ${lesson.id} is locked, redirecting to gate ${fallback}`);
      this.persistCurrentLesson(fallback);
      this.state.set('lesson', { id: fallback });
      return;
    }

    if (!courseData[idx].loaded) {
      console.log(`loading lesson ${lesson.id}`);
      const lessonData = await callServer({
        action: 'get_lesson_content',
        course_id: this.state.get('courseId'),
        lesson_id: lesson.id
      });

      //get extended data of this lesson and merge with received information
      lesson = { ...courseData[idx], ...lessonData, loaded: true };
      courseData[idx] = lesson;

      //set the lesson title on screen
      coursePage.querySelector('.lesson-materials .lesson-title').innerText = lesson.title;

      this.state.set('course-data', courseData);
      this.state.set('lesson', lesson);
    }

    this.setLayout(lesson.videos?.length ? 'split' : 'text');

    const lessonTitles = coursePage.querySelectorAll('.current-lesson-title .lesson-title');
    lessonTitles.forEach(title => (title.innerText = lesson.title));

    const vc = coursePage.querySelector('.video-container');

    //force rerender
    this.state.set('curr-video', 0, true);

    this.state.get('sidebar').querySelector('.sidebar-lesson.selected')?.classList?.remove('selected');
    this.state.get('sidebar').querySelector(`.sidebar-lesson[lesson-id='${lesson.id}']`)?.classList.add('selected');

    this.state.set('tab', 'content');

    this.persistCurrentLesson(lesson.id);
  };

  /**
   * How much of a lesson the student has watched, 0-100, from the loaded
   * progress (summed over its videos). 0 when there's no progress yet.
   */
  lessonPercent = lesson => {
    try {
      const progress = this.state.get('student-progress');
      const treeLesson =
        progress.course_tree[this.state.get('courseId')].modules[lesson.module_id].lessons[lesson.id];
      const lessonProgress = progress.course_progress?.[lesson.id];
      if (!lessonProgress) return 0;

      const passed = Object.values(lessonProgress).reduce((sum, video) => sum + video.percent, 0);
      return parseInt((passed / (treeLesson.videos.length * 100)) * 100) || 0;
    } catch (ex) {
      return 0;
    }
  };

  /**
   * Skipping only matters on a lesson the sequential lock applies to and that
   * isn't seen yet. Seen = past the server's SEQUENTIAL_GATE_THRESHOLD (80%),
   * the point where the next lesson already opens, so a skip would do nothing.
   */
  canSkip = lesson => !!(lesson.sequential && lesson.count_progress) && this.lessonPercent(lesson) < 80;

  skipLesson = async (fromFloating = false) => {
    const lesson = this.state.get('lesson');
    if (!lesson?.id) return;

    // The floating button doubles as "next video" while the lesson has one
    // left (see updateSkipButton). The sidebar's "דלג" is always a real skip.
    const nextVideo = fromFloating ? this.nextVideoToWatch(lesson) : -1;
    if (nextVideo > -1) return this.goToVideo(nextVideo);

    // A seen lesson already opens the next one — just move on, without
    // recording a skip (it would also reach the CRM as `skipped`).
    if (this.canSkip(lesson)) {
      const result = await callServer({
        action: 'skip_lesson',
        lesson_id: lesson.id
      });
      if (!result) return;
    }

    // Re-fetch lessons (so `open` flags reflect the unlocked next lesson),
    // quizzes (skipping the last lesson of a module unlocks its quiz, and the
    // row keeps its stale `locked` flag until something re-reads it) and
    // progress (so the sidebar bars re-color), then move on.
    await this.loadLessons();
    await this.loadQuizzes();
    await this.loadProgress();

    const courseData = this.state.get('course-data');
    const idx = courseData.findIndex(l => l.id === lesson.id);
    if (idx > -1 && idx < courseData.length - 1) {
      this.state.set('lesson', courseData[idx + 1]);
    }
  };

  cleanupVideoEvents = () => {
    let player = this.state.get('vimeo-player');
    if (player) {
      player.off('timeupdate');
      player.off('ended');
    } else {
      const vc = this.state.get('coursePage').querySelector('.video-container');
      const video = vc.querySelector('video');
      if (video) {
        video.removeEventListener('timeupdate');
        video.removeEventListener('ended');
      }
    }
  };

  loadCurrentVideo = async current => {
    let coursePage = this.state.get('coursePage');
    this.lastProgressCall = null;

    this.cleanupVideoEvents();
    const lesson = this.state.get('lesson');
    const vc = this.state.get('coursePage').querySelector('.video-container');

    this.renderParts();
    // Keep the chip of the video on screen in view when the strip scrolls.
    const strip = coursePage.querySelector('.lesson-parts');
    const chip = strip.querySelector('.lesson-part.current');
    if (chip) strip.scrollLeft += chip.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - chip.offsetWidth) / 2;
    this.updatePartsFade();

    if (lesson.videos?.length) {
      vc.classList.remove('no-videos-available');
      if (this.state.get('layout') === 'text') this.setLayout('split');

      let iframeId = `ifrm_${Math.floor(Math.random() * 10000000)}`;
      const url = lesson.videos[current].video_id
        ? `https://player.vimeo.com/video/${lesson.videos[current].video_id}`
        : lesson.videos[current].url;
      vc.innerHTML = `
          <iframe 
            src="${url}"
            height="400"
            id=${iframeId}
            width="auto"
            frameborder="0" 
            allow="autoplay; fullscreen; picture-in-picture" 
            allowfullscreen
            title="${lesson.videos[current].caption?.length ? lesson.videos[current].caption : lesson.title}">
          </iframe>
        `;
      let iframe = document.querySelector(`#${iframeId}`);
      let player = new Vimeo.Player(iframe);
      this.state.set('vimeo-player', player);
      this.enableDefaultCaptions(player);

      const savedProgress = this.state.get('student-progress')?.course_progress?.[lesson.id]?.[lesson.videos[current].video_id];
      if (this.state.get('auto-advancing')) {
        this.state.set('auto-advancing', false);
        player.ready().then(() => player.play());
      } else if (savedProgress?.seconds > 0 && savedProgress?.percent < 100) {
        player.ready().then(() => player.setCurrentTime(savedProgress.seconds));
      }

      const vimeoPlayerEvent = async data => {
        this.reportProgress(lesson, lesson.videos[current], Math.floor(data.percent * 100), data.seconds);
      };
      player.on('timeupdate', vimeoPlayerEvent);
      player.on('ended', async data => {
        await vimeoPlayerEvent(data);
        // The student may have moved on while the progress call was in flight.
        if (this.state.get('lesson')?.id !== lesson.id || this.state.get('curr-video') !== current) return;

        const hasNext = current < lesson.videos.length - 1;
        if (this.state.get('auto-advance')) this.autoAdvanceToNextVideo();
        else if (hasNext) this.showVideoEndCard(current + 1);
        // The index only blinks when the lesson is really over.
        if (!hasNext) this.blinkNavIcon();
      });
    } else {
      // Don't auto-mark a locked text lesson 100% — the server now rejects
      // it (gate enforcement in setStudentProgress) but firing the call at
      // all would still trigger callServer's error modal. loadLesson should
      // have redirected away from locked lessons by now; this is a safety
      // belt for stale state or race conditions.
      if (lesson.open !== false) {
        this.reportProgress(lesson, { video_id: 'text' }, 100, 0);
      }
      setTimeout(() => this.blinkNavIcon(), 500);

      vc.classList.add('no-videos-available');
      this.setLayout('text');
      vc.innerHTML = `<label>לשיעור זה אין סרטונים</label>`;
    }
  };

  reportProgress = async (lesson, video, percent, seconds) => {
    if (percent < 100 && this.lastProgressCall && Math.floor((new Date() - this.lastProgressCall) / 1000) < 10) return;

    this.lastProgressCall = new Date();
    const courseId = this.state.get('courseId');
    const studentProgress = this.state.get('student-progress');
    const currentCoursePercent = studentProgress?.progress?.[courseId]?.percent ?? -1;

    await callServer({
      action: 'set_student_progress',
      course_id: courseId,
      module_id: lesson.module_id,
      lesson_id: lesson.id,
      video_id: video.video_id,
      percent: percent,
      seconds: seconds,
      progress: currentCoursePercent
    });

    // On lesson-completing events, also refresh lessons so a sequential-locked
    // next lesson updates its `open` flag in the sidebar. Awaited so any
    // immediately-following auto-advance sees the fresh state. Quizzes come
    // along for the ride: on a sequential course, finishing the last lesson
    // of a module is exactly what unlocks that module's quiz, so without this
    // the quiz row would stay greyed out until a page reload.
    if (percent >= 100) {
      await this.loadLessons();
      await this.loadQuizzes();
    }
    await this.loadProgress();
  };

  determineInitialLesson = () => {
    //maintain progress to local storage
    let progress = localStorage.getItem('course_progress');

    if (!progress) progress = {};
    else progress = JSON.parse(progress);

    if (progress[this.state.get('courseId')]) return progress[this.state.get('courseId')];

    let coursePage = this.state.get('coursePage');
    return parseInt(coursePage.getAttribute('lesson-id'));
  };
  persistCurrentLesson = lessonId => {
    //maintain progress to local storage
    let progress = localStorage.getItem('course_progress');

    if (!progress) progress = {};
    else progress = JSON.parse(progress);

    progress[this.state.get('courseId')] = lessonId;
    localStorage.setItem('course_progress', JSON.stringify(progress));
  };

  autoAdvanceToNextVideo = () => {
    const coursePage = this.state.get('coursePage');
    const vc = coursePage.querySelector('.video-container');
    const lesson = this.state.get('lesson');
    const currentVideo = this.state.get('curr-video');

    if (!lesson.videos?.length) return;

    vc.innerHTML = `<div style="display: flex; align-items: center; justify-content: center; height: 300px; font-size: 18px; background: black; color:white;">טוען את הסרטון הבא...</div>`;

    setTimeout(() => {
      this.state.set('auto-advancing', true);

      // Check if there's a next video in current lesson
      if (lesson.videos?.length && currentVideo < lesson.videos.length - 1) {
        this.state.set('curr-video', currentVideo + 1);
        return;
      }

      // Move to next lesson
      const courseData = this.state.get('course-data');
      const currentLessonIndex = courseData.findIndex(l => l.id === lesson.id);

      if (currentLessonIndex !== -1 && currentLessonIndex < courseData.length - 1) {
        const nextLesson = courseData[currentLessonIndex + 1];
        // Sequential gate: don't auto-advance into a still-locked lesson.
        if (nextLesson.open === false) return;
        this.state.set('lesson', nextLesson);
      }
    }, 3000);
  };

  /**
   * If the lesson content already uses HTML block-level structure (paragraphs,
   * headings, lists, tables, etc.), let it flow normally — its own tags carry
   * the visual rhythm. Only when it's plain text (raw `\n`s with no
   * block-level markup) do we convert newlines to <br>. This is the inverse
   * of v1.2.1's blanket `white-space: pre-wrap`, which over-indented
   * HTML-formatted lessons because the inter-tag whitespace was preserved.
   */
  autoBr = content => {
    if (!content) return '';
    if (/<(p|div|br|h[1-6]|ul|ol|li|table|pre|blockquote|section|article|hr)\b/i.test(content)) {
      return content;
    }
    return content.replace(/\n/g, '<br>');
  };

  showLessonTab = tab => {
    let lesson = this.state.get('lesson');
    let content = '';
    switch (tab) {
      case 'content':
        content = this.autoBr(lesson.lessonContent);
        break;
      case 'additional':
        content = '';
        // Guard against a bare id / "0" leaking through from older data — only
        // an actual URL should produce a download link.
        if (/^(https?:)?\/\//i.test(lesson.presentation || ''))
          content += `<p><a target="_blank" href="${lesson.presentation}">לחץ כאן להורדת המצגת של השיעור</a><br/></p>`;
        if (lesson.additionalFiles?.length) content += `<p>${this.autoBr(lesson.additionalFiles)}</p>`;
        break;
      case 'homework':
        content = this.autoBr(lesson.homework);
        break;
      case 'student-notes':
        content = `<div class="notebook-container"><div class="notebook-lines"></div><div class="student-notes" contenteditable="true" spellcheck="false">${lesson?.studentNotes || ''}</div></div>`;
        break;
    }

    let coursePage = this.state.get('coursePage');
    let navs = document.querySelectorAll('.lesson-materials-nav li');
    navs.forEach(nav => nav.classList.remove('selected'));
    document.querySelector(`.lesson-materials-nav li[tab-id='${tab}']`).classList.add('selected');
    this.moveTabIndicator();

    // Restart the fade-in so every change of tab plays it.
    const viewer = coursePage.querySelector('.lesson-content-viewer');
    viewer.innerHTML = content;
    viewer.classList.remove('tab-enter');
    void viewer.offsetWidth;
    viewer.classList.add('tab-enter');

    if (document.querySelector('table.screeners.table')) {
      window.screeners.init();
    }

    coursePage.querySelectorAll('tr[data-href]').forEach(row => {
      row.addEventListener('click', e => {
        if (e.target.closest('a')) return;
        window.open(row.getAttribute('data-href'), '_blank');
      });
    });

  };

  loadLessons = async () => {
    const lessondata = await callServer({
      action: 'get_lessons',
      class_id: this.state.get('classId')
    });

    this.state.set('course-data', lessondata);
  };

  loadQuizzes = async () => {
    const quizzes = await callServer({
      action: 'get_course_quizzes',
      course_id: this.state.get('courseId')
    });

    this.state.set('quizzes', Array.isArray(quizzes) ? quizzes : []);
  };

  blinkNavIcon = () => {
    const btns = document.querySelectorAll('.nav-lessons');
    btns.forEach(btn => {
      btn.classList.remove('blink');
      void btn.offsetWidth; // force reflow to restart animation
      btn.classList.add('blink');
    });
    setTimeout(() => btns.forEach(btn => btn.classList.remove('blink')), 2500);
  };

  /**
   * Sidebar icons are built in JS, so they don't get the ?ver= that
   * wp_enqueue_* stamps onto scripts and styles. Append the plugin version
   * ourselves, otherwise a redrawn icon stays invisible behind the cache.
   */
  iconUrl = name =>
    `${window.school_info.theme_url}assets/images/${name}.svg?ver=${window.school_info.version || ''}`;

  /**
   * Shield-with-a-question-mark marking a module quiz. Inlined rather than
   * loaded as a file like the lesson icons, because it has three states that
   * differ only in stroke and colour — one shape driven by CSS beats three
   * near-identical SVGs kept in sync by hand (and it can't go stale in the
   * browser cache).
   *
   * `state` is '' (not taken → dashed), 'attempted' (done, no pass mark →
   * solid neutral), or 'attempted passed' / 'attempted failed' (solid green /
   * red). Strokes use currentColor so the CSS only has to set `color` — which
   * also means the locked-row rule greys the icon out for free.
   */
  quizIconSvg = state =>
    `<svg class="quiz-icon ${state}" viewBox="0 0 50 50" aria-hidden="true" focusable="false">
      <path class="quiz-icon-shield" d="M11,4.5 H39 A3.5,3.5 0 0 1 42.5,8 V24 C42.5,34.6 35,42.1 25,45.5 C15,42.1 7.5,34.6 7.5,24 V8 A3.5,3.5 0 0 1 11,4.5 Z"/>
      <g transform="translate(25,23) scale(0.9) translate(-25,-25)">
        <path class="quiz-icon-mark" d="M18.7,19.8C18.7,15.5 21.6,13.2 25,13.2C28.6,13.2 31.3,15.7 31.3,19.3C31.3,22.4 29.6,23.8 27.5,25.3C25.9,26.4 25.1,27.5 25.1,29.4"/>
        <circle class="quiz-icon-dot" cx="25.1" cy="35.4" r="2.2"/>
      </g>
    </svg>`;

  toggleMobileSidebar = show => {
    const sidebar = this.state.get('sidebar');
    sidebar.classList.toggle('show', !!show);
    if (!show) return;

    // Land on where the student is. Centred by hand rather than with
    // scrollIntoView, which would also scroll the page behind the overlay.
    const selected = sidebar.querySelector('.sidebar-lesson.selected');
    if (!selected) return;
    // Rows of a collapsed module are display:none and have no position.
    selected.closest('.sidebar-module')?.classList.add('open');
    const offset = selected.getBoundingClientRect().top - sidebar.getBoundingClientRect().top;
    sidebar.scrollTop += offset - (sidebar.clientHeight - selected.offsetHeight) / 2;
  };

  showSidebar = () => {
    const lessondata = this.state.get('course-data');

    const sidebar = this.state.get('sidebar');

    //remove all .sidebar-module from the sidebar
    sidebar.querySelectorAll('.sidebar-module').forEach(m => m.remove());

    const modules = lessondata.reduce((arr, curr) => {
      if (!arr.find(m => m.id === curr.module_id))
        arr.push({ id: curr.module_id, title: curr.module_title, order: curr.module_order, intro: curr.intro_module });
      return arr;
    }, []);

    // A module can hold nothing but a quiz (a final exam, typically). It has no
    // lessons, so the reduce above never saw it — add it from the quiz list.
    const quizzes = this.state.get('quizzes') || [];
    quizzes.forEach(quiz => {
      if (modules.find(m => String(m.id) === String(quiz.module_id))) return;
      modules.push({
        id: quiz.module_id,
        title: quiz.module_name,
        order: quiz.module_order,
        intro: quiz.intro_module ? 1 : 0
      });
    });

    modules.sort((a, b) => a.order - b.order);

    //count intro modules
    let introModules = modules.filter(m => parseInt(m.intro) === 1).length;

    //add modules to sidebar
    modules.forEach(module => {
      sidebar.insertAdjacentHTML(
        'beforeend',
        `<div class="sidebar-module" 
        id="module_${module.id}">
        <div class="sidebar-module-header" >
          <label>${
            parseInt(module.intro) === 1
              ? `מבוא: ${module.title}`
              : `מודול ${module.order - introModules}: ${module.title}`
          }</label>
          <span class="opener">›</span>
        </div>
      </div>`
      );

      const domModule = sidebar.querySelector(`#module_${module.id}`);
      domModule.addEventListener('click', e => {
        // Only toggle when the user clicks the module header itself.
        // Lesson rows have their own click semantics (navigate / skip) and
        // bubble up here — without this guard the module would collapse and
        // re-open every time the student hits the in-row "דלג" button.
        if (e.target.closest('.sidebar-lesson, .sidebar-lesson-videos')) return;
        e.preventDefault();
        domModule.classList.toggle('open');
      });
    });

    lessondata.forEach(lesson => {
      let currLesson = this.state.get('lesson');
      let isCurrent = currLesson.id === lesson.id;

      let currModule = sidebar.querySelector(`#module_${lesson.module_id}`);
      if (isCurrent) currModule.classList.add('open');

      //add module lessons
      const progress = this.state.get('student-progress');
      const course = this.state.get('courseId');

      var showPlay = true;

      //calculate progress
      var background = 'white';
      // Vimeo ids of the lesson's videos, when it has more than one.
      var videoIds = [];
      try {
        const courseTreeLesson = progress.course_tree[course].modules[lesson.module_id].lessons[lesson.id];
        showPlay = courseTreeLesson.videos[0] !== 'text';
        if (showPlay && courseTreeLesson.videos.length > 1) videoIds = courseTreeLesson.videos;
      } catch (ex) {}
      const pct = this.lessonPercent(lesson);
      if (pct > 0) {
        background = `linear-gradient(to top, #46da9c 0, #46da9c ${pct}%, white ${pct}%, white 100%)`;
      }

      // Inline "דלג" button is rendered once per row for count_progress
      // sequential lessons not yet seen (see canSkip), and shown by CSS only
      // on `.sidebar-lesson.selected`.
      // Always built into the row so we don't have to re-render the sidebar
      // when the currently-selected lesson changes — selection just moves
      // the .selected class.
      const skipBtnHtml = this.canSkip(lesson)
        ? `<button type="button" class="skip-lesson skip-lesson-sidebar">דלג</button>`
        : '';

      const countPill = videoIds.length ? ` <span class="video-count-pill">${videoIds.length} סרטונים</span>` : '';
      const labelHtml = `${lesson.title}${countPill}${this.opensAtHtml(lesson)}`;

      // One row per video, built for every multi-video lesson and shown by CSS
      // only under the `.selected` one — same reasoning as the skip button.
      const currVideo = this.state.get('curr-video') || 0;
      const videosHtml = !videoIds.length
        ? ''
        : `<div class="sidebar-lesson-videos" lesson-id="${lesson.id}">${videoIds
            .map((videoId, i) => {
              const percent = this.videoPercent(lesson.id, videoId);
              const playing = isCurrent && i === currVideo;
              // The playing row is marked by its icon, so its text is free to
              // say how far the student got.
              const state = percent >= 95 ? 'נצפה ✓' : percent > 0 ? `${percent}%` : 'טרם נצפה';
              return `<div class="sidebar-video${playing ? ' current' : ''}" data-video="${i}">סרטון ${i + 1} · ${state}</div>`;
            })
            .join('')}</div>`;

      var lessonDiv = currModule.querySelector(`.sidebar-lesson[lesson-id='${lesson.id}']`);
      if (!lessonDiv) {
        //check if currModule contains lessons and add in the right order
        const lessons = currModule.querySelectorAll('.sidebar-lesson');
        let insertBefore = null;
        lessons.forEach(l => {
          if (parseInt(l.getAttribute('order')) > parseInt(lesson.lesson_number)) {
            insertBefore = l;
          }
        });

        if (!insertBefore) {
          currModule.insertAdjacentHTML(
            'beforeend',
            `<div class="sidebar-lesson${isCurrent ? ' selected' : ''}${lesson.open ? '' : ' locked'}"
            course-id="${this.state.get('courseId')}"
            module-id="${lesson.module_id}"
            order="${lesson.lesson_number}"
            lesson-id="${lesson.id}">
            <label>${labelHtml}</label>
            ${skipBtnHtml}
            <img class='play-icon' src="${this.iconUrl(showPlay ? 'play' : 'text')}" style='background:${background}' />
          </div>${videosHtml}`
          );
        } else {
          insertBefore.insertAdjacentHTML(
            'beforebegin',
            `<div class="sidebar-lesson${isCurrent ? ' selected' : ''}${lesson.open ? '' : ' locked'}"
            course-id="${this.state.get('courseId')}"
            module-id="${lesson.module_id}"
            order="${lesson.lesson_number}"
            lesson-id="${lesson.id}">
            <label>${labelHtml}</label>
            ${skipBtnHtml}
            <img class='play-icon' src="${this.iconUrl(showPlay ? 'play' : 'text')}" style='background:${background}' />
          </div>${videosHtml}`
          );
        }

        //lesson selection
        lessonDiv = currModule.querySelector(`.sidebar-lesson[lesson-id='${lesson.id}']`);
        lessonDiv.addEventListener('click', this.changeLesson);
      } else {
        lessonDiv.querySelector('.play-icon').style.background = background;
        // Keep the lock visual in sync with the latest server-side `open` flag,
        // so completing a sequential lesson unlocks the next one without a reload.
        lessonDiv.classList.toggle('locked', !lesson.open);
        lessonDiv.querySelector('label').innerHTML = labelHtml;
        // Watching past the threshold makes the skip pointless — drop it.
        if (!skipBtnHtml) lessonDiv.querySelector('.skip-lesson-sidebar')?.remove();
      }
    });

    // Quizzes go in last, after every lesson row exists, so each one lands at
    // the bottom of its module. (The lesson insertion above orders by the
    // `order` attribute, which a quiz row deliberately doesn't have.)
    const currentQuiz = this.state.get('quiz');
    quizzes.forEach(quiz => {
      const domModule = sidebar.querySelector(`#module_${quiz.module_id}`);
      if (!domModule) return;

      const isCurrent = currentQuiz?.module_id === quiz.module_id;
      if (isCurrent) {
        domModule.classList.add('open');
        // The lessons loop above marked the last-visited lesson as selected;
        // while a quiz is open it owns the selection instead.
        sidebar.querySelectorAll('.sidebar-lesson.selected').forEach(el => el.classList.remove('selected'));
      }

      const attempt = quiz.attempt;
      // Only a quiz that actually gates has a verdict. On a self-check quiz
      // every submission "passes", so pass/fail colouring there would be
      // meaningless — it reads as done (solid, neutral) instead.
      const verdict = !attempt ? '' : quiz.pass_score > 0 ? (attempt.passed ? ' passed' : ' failed') : ' neutral';
      const badge = attempt ? `<span class="quiz-score-badge${verdict}">${attempt.score}%</span>` : '';

      domModule.insertAdjacentHTML(
        'beforeend',
        `<div class="sidebar-lesson sidebar-quiz${isCurrent ? ' selected' : ''}${quiz.locked ? ' locked' : ''}"
          module-id="${quiz.module_id}">
          <label>${this.escapeHtml(quiz.title)}</label>
          ${badge}
          ${this.quizIconSvg(attempt ? `attempted${verdict}` : '')}
        </div>`
      );

      domModule.querySelector(`.sidebar-quiz[module-id='${quiz.module_id}']`).addEventListener('click', e => {
        e.stopPropagation();
        e.preventDefault();
        this.showQuiz(quiz.module_id);
        this.toggleMobileSidebar(false);
      });
    });
  };

  // --- Module quiz --------------------------------------------------------

  /**
   * Quiz titles, questions and answers are plain-text fields in the admin, so
   * they're rendered as text — unlike lesson content, which is deliberately
   * HTML.
   */
  escapeHtml = value =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  /**
   * The quiz takes over the whole .lesson area. Lesson navigation exits the
   * mode again (see loadLesson), so the two views can never be on screen at
   * the same time.
   */
  setQuizMode = on => {
    const coursePage = this.state.get('coursePage');
    coursePage.querySelector('.lesson').classList.toggle('quiz-mode', !!on);
    if (!on) this.state.set('quiz', null);
  };

  showQuiz = async moduleId => {
    const quiz = await callServer({
      action: 'get_quiz',
      module_id: moduleId
    });
    if (!quiz) return;

    // Answers the student has picked but not yet submitted, keyed by question
    // id. Kept out of `quiz` so re-rendering the results view can't resurrect
    // them.
    this.state.set('quiz-answers', {});
    this.state.set('quiz', quiz);
    this.setQuizMode(true);

    const coursePage = this.state.get('coursePage');
    coursePage.querySelector('.quiz-view .quiz-title').innerText = quiz.title;

    const sidebar = this.state.get('sidebar');
    sidebar.querySelector('.sidebar-lesson.selected')?.classList.remove('selected');
    sidebar.querySelector(`.sidebar-quiz[module-id='${moduleId}']`)?.classList.add('selected');

    this.renderQuiz();
    window.scrollTo(0, 0);
  };

  recordQuizAnswer = radio => {
    const answers = this.state.get('quiz-answers') || {};
    answers[parseInt(radio.getAttribute('data-question-id'))] = parseInt(radio.value);
    this.state.set('quiz-answers', answers);

    const coursePage = this.state.get('coursePage');
    coursePage.querySelectorAll('.quiz-answer').forEach(answer => answer.classList.remove('checked'));
    coursePage
      .querySelectorAll('.quiz-answer input[type="radio"]:checked')
      .forEach(checked => checked.closest('.quiz-answer').classList.add('checked'));

    const quiz = this.state.get('quiz');
    const submit = coursePage.querySelector('.quiz-submit');
    if (submit) submit.disabled = Object.keys(answers).length < quiz.questions.length;
  };

  renderQuiz = () => {
    const quiz = this.state.get('quiz');
    const body = this.state.get('coursePage').querySelector('.quiz-view .quiz-body');
    if (!quiz || !body) return;

    body.innerHTML = quiz.attempt ? this.quizResultHtml(quiz) : this.quizFormHtml(quiz);
  };

  quizFormHtml = quiz => {
    const intro =
      quiz.pass_score > 0
        ? `<p class="quiz-intro">ציון עובר: ${quiz.pass_score}%.${
            quiz.blocking ? ' עד לעמידה בציון העובר, המשך הקורס נעול.' : ''
          }</p>`
        : `<p class="quiz-intro">בוחן לתרגול עצמי, ללא ציון עובר.</p>`;

    const questions = quiz.questions
      .map(
        (question, index) => `
        <div class="quiz-question">
          <div class="quiz-question-text"><span class="quiz-question-num">${index + 1}</span>${this.escapeHtml(
          question.text
        )}</div>
          <div class="quiz-answers">
            ${question.options
              .map(
                (option, optionIndex) => `
              <label class="quiz-answer">
                <input type="radio" name="quiz_q_${question.id}" data-question-id="${question.id}" value="${optionIndex}" />
                <span>${this.escapeHtml(option)}</span>
              </label>`
              )
              .join('')}
          </div>
        </div>`
      )
      .join('');

    return `${intro}
      <div class="quiz-questions">${questions}</div>
      <div class="quiz-actions">
        <button type="button" class="quiz-submit" disabled>שלח תשובות</button>
      </div>`;
  };

  /**
   * The lesson that follows a module's quiz: the quiz renders after that
   * module's last lesson, so it's whatever comes next in course order.
   * Returns null when the quiz closes the course, or when the next lesson is
   * still gated (drip / sequential) — there'd be nothing to navigate to.
   */
  nextLessonAfterQuiz = moduleId => {
    const courseData = this.state.get('course-data') || [];

    let lastOfModule = -1;
    courseData.forEach((lesson, i) => {
      if (parseInt(lesson.module_id) === parseInt(moduleId)) lastOfModule = i;
    });
    if (lastOfModule === -1) return null;

    const next = courseData[lastOfModule + 1];
    return next && next.open !== false ? next : null;
  };

  quizResultHtml = quiz => {
    const attempt = quiz.attempt;
    const gating = quiz.pass_score > 0;

    let verdict = `<p class="quiz-verdict">השלמת את הבוחן.</p>`;
    if (gating) {
      verdict = attempt.passed
        ? `<p class="quiz-verdict passed">עברת בהצלחה! ציון עובר: ${quiz.pass_score}%</p>`
        : `<p class="quiz-verdict failed">לא עברת. ציון עובר: ${quiz.pass_score}%${
            quiz.blocking ? ' — המשך הקורס ייפתח לאחר שתעבור.' : ''
          }</p>`;
    }

    // The questions always stay on screen after submitting — having your work
    // vanish and be replaced by a bare number is disorienting, and you can't
    // learn anything from it. What varies is only how much is marked up:
    // correct answers are in the payload solely when the quiz permits
    // revealing them (see Quiz::can_reveal), so without that we still show
    // every question with the student's own pick highlighted, just no verdict
    // per answer.
    const review = `<div class="quiz-questions reviewed">
          ${quiz.questions
            .map((question, index) => {
              const given = attempt.answers?.[question.id];
              const options = question.options
                .map((option, optionIndex) => {
                  const isGiven = optionIndex === given;
                  const isCorrect = quiz.can_reveal && optionIndex === question.correct;
                  const isWrongPick = quiz.can_reveal && isGiven && !isCorrect;
                  const cls = `quiz-answer reviewed${isCorrect ? ' correct' : ''}${
                    isWrongPick ? ' wrong' : ''
                  }${!quiz.can_reveal && isGiven ? ' chosen' : ''}`;
                  const mark = isCorrect ? '✔' : isWrongPick ? '✘' : !quiz.can_reveal && isGiven ? '●' : '';
                  return `<div class="${cls}"><span class="quiz-answer-mark">${mark}</span><span>${this.escapeHtml(
                    option
                  )}</span></div>`;
                })
                .join('');
              return `<div class="quiz-question">
                <div class="quiz-question-text"><span class="quiz-question-num">${index + 1}</span>${this.escapeHtml(
                question.text
              )}</div>
                <div class="quiz-answers">${options}</div>
              </div>`;
            })
            .join('')}
        </div>`;

    // Carry on only when the student is actually clear to: `passed` is already
    // true for every submission on a quiz with no minimum score (see
    // Quiz::grade), so this covers both "passed" and "nothing to pass".
    const nextLesson = attempt.passed ? this.nextLessonAfterQuiz(quiz.module_id) : null;
    const continueButton = nextLesson
      ? `<button type="button" class="quiz-next-lesson">המשך לשיעור הבא</button>`
      : '';

    // Answers first, then the reset button, then the score last — the score
    // reads as the conclusion of the review rather than a headline above it.
    return `${review}
      <div class="quiz-actions">
        ${continueButton}
        <button type="button" class="quiz-reset">איפוס הבוחן</button>
      </div>
      <div class="quiz-score-card${gating ? (attempt.passed ? ' passed' : ' failed') : ''}">
        <span class="quiz-score-value">${attempt.score}%</span>
        <span class="quiz-score-detail">${attempt.correct_count} מתוך ${attempt.total_count} תשובות נכונות</span>
      </div>
      ${verdict}`;
  };

  submitQuiz = async () => {
    const quiz = this.state.get('quiz');
    const answers = this.state.get('quiz-answers') || {};

    if (Object.keys(answers).length < quiz.questions.length) {
      notifications.show('יש לענות על כל השאלות', 'error');
      return;
    }

    const result = await callServer({
      action: 'submit_quiz',
      module_id: quiz.module_id,
      answers: JSON.stringify(answers)
    });
    if (!result) return;

    quiz.attempt = {
      score: result.score,
      correct_count: result.correct_count,
      total_count: result.total_count,
      passed: result.passed,
      answers: answers
    };
    quiz.can_reveal = result.can_reveal;
    if (result.questions) quiz.questions = result.questions;
    this.state.set('quiz', quiz);

    this.renderQuiz();

    // A blocking quiz that just got passed unlocks the rest of the course —
    // re-pull the lesson gates and the badges before redrawing the sidebar.
    await this.loadLessons();
    await this.loadQuizzes();
    this.showSidebar();
    // Again, now that the lessons know they're unlocked: the first render ran
    // against the old gates, so on a blocking quiz the next lesson still read
    // as locked and the "continue" button was left out.
    this.renderQuiz();

    // The score now sits below the reviewed answers, so on anything longer
    // than a couple of questions it lands off-screen — bring it into view or
    // submitting looks like it did nothing. .quiz-body is the scroll
    // container here, not the window, so scrollIntoView is what moves it.
    this.state
      .get('coursePage')
      .querySelector('.quiz-view .quiz-score-card')
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  resetQuiz = () => {
    const quiz = this.state.get('quiz');

    // A passed blocking quiz is what's holding the rest of the course open —
    // say so, because resetting it re-locks everything after this module.
    const warning =
      quiz.blocking && quiz.attempt?.passed
        ? ' שים לב: המשך הקורס יינעל שוב עד שתעבור את הבוחן מחדש.'
        : '';

    remodaler.show({
      title: 'איפוס הבוחן',
      message: `התוצאה הקיימת תימחק ותוכל לענות על הבוחן מחדש. להמשיך?${warning}`,
      type: remodaler.types.CONFIRM,
      confirmText: 'איפוס',
      confirm: async () => {
        const result = await callServer({
          action: 'reset_quiz',
          module_id: quiz.module_id
        });
        if (!result) return;

        await this.loadLessons();
        await this.loadQuizzes();
        await this.showQuiz(quiz.module_id);
        this.showSidebar();
      }
    });
  };

  // "Opens on …" line for a lesson the class has scheduled for later.
  // open_at is site time, "Y-m-d H:i".
  opensAtHtml = lesson => {
    if (lesson.released !== false || !lesson.open_at) return '';
    const [date, time] = lesson.open_at.split(' ');
    const [y, m, d] = date.split('-').map(Number);
    const day = y === new Date().getFullYear() ? `${d}.${m}` : `${d}.${m}.${y}`;
    return `<small class="opens-at">ייפתח ב־${day} בשעה ${time}</small>`;
  };

  changeLesson = e => {
    // The inline `דלג` button lives inside the .sidebar-lesson row so its
    // click bubbles here before the delegated .skip-lesson handler can
    // stop propagation — bail out so we don't navigate AND skip.
    if (e.target.closest('.skip-lesson')) return;
    e.stopPropagation();
    e.preventDefault();
    let lessonId = parseInt(e.target.closest('.sidebar-lesson').getAttribute('lesson-id'));
    let lesson = this.state.get('course-data').find(ld => ld.id === lessonId);

    this.openLesson(lesson);
    this.toggleMobileSidebar(false);
  };

  /**
   * Navigate to a lesson, leaving the quiz view if it's open.
   *
   * The special case: when the target is the lesson we were already on before
   * opening the quiz, the `lesson` state doesn't change, so its listener never
   * fires and loadLesson — which is what closes the quiz view — never runs.
   * Do both of its jobs here instead.
   */
  openLesson = lesson => {
    if (!lesson) return;

    if (this.state.get('quiz') && this.state.get('lesson')?.id === lesson.id) {
      this.setQuizMode(false);
      const sidebar = this.state.get('sidebar');
      sidebar.querySelectorAll('.sidebar-lesson.selected').forEach(el => el.classList.remove('selected'));
      sidebar.querySelector(`.sidebar-lesson[lesson-id='${lesson.id}']`)?.classList.add('selected');
      return;
    }

    this.state.set('lesson', lesson);
  };
}

var _classroom = new Classroom();
var _lobby = new Lobby();
var _currentScript = document.currentScript;

JSUtils.domReady(async () => {
  _lobby.init();
  _classroom.init();
});
