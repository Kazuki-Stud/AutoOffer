import { beforeEach, describe, expect, it } from 'vitest';
import {
    classifyActionButtons,
    discoverApplyTarget,
    fillAriaComboboxControl,
    fillCheckboxControl,
    fillRadioGroupControl,
    fillSelectControl,
    getControlOptions,
    matchCustomAnswer,
} from '../../extension/formHelpers.js';

describe('Batch B: Rich Form Controls, Button Safety Classifier & Apply-Link Discovery', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
        Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, value: 120 });
        Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, value: 32 });
        HTMLElement.prototype.getClientRects = () => [{ width: 120, height: 32 }];
    });

    it('fills select dropdowns, radio groups, checkboxes, and ARIA comboboxes cleanly', async () => {
        document.body.innerHTML = `
            <form>
                <label for="country">Country</label>
                <select id="country">
                    <option value="">Select...</option>
                    <option value="LT">Lithuania</option>
                    <option value="DE">Germany</option>
                </select>

                <fieldset>
                    <legend>Are you authorized to work in the EU?</legend>
                    <input type="radio" id="auth-yes" name="work_auth" value="1" />
                    <label for="auth-yes">Yes</label>
                    <input type="radio" id="auth-no" name="work_auth" value="0" />
                    <label for="auth-no">No</label>
                </fieldset>

                <label><input type="checkbox" id="consent" /> I accept the privacy policy</label>

                <div role="combobox" id="exp-combo" aria-label="Seniority">Select</div>
                <ul role="listbox">
                    <li role="option">Junior</li>
                    <li role="option">Senior</li>
                </ul>
            </form>
        `;

        const selectEl = document.getElementById('country');
        expect(getControlOptions(selectEl)).toHaveLength(2);
        expect(fillSelectControl(selectEl, 'Lithuania')).toBe(true);
        expect(selectEl.value).toBe('LT');

        const radioEl = document.getElementById('auth-yes');
        expect(getControlOptions(radioEl)).toHaveLength(2);
        expect(fillRadioGroupControl(radioEl, 'Yes')).toBe(true);
        expect(radioEl.checked).toBe(true);

        const cbEl = document.getElementById('consent');
        expect(fillCheckboxControl(cbEl, 'true')).toBe(true);
        expect(cbEl.checked).toBe(true);

        const comboEl = document.getElementById('exp-combo');
        let clickedOption = false;
        document.querySelectorAll('[role="option"]')[1].addEventListener('click', () => {
            clickedOption = true;
        });
        expect(await fillAriaComboboxControl(comboEl, 'Senior')).toBe(true);
        expect(clickedOption).toBe(true);
    });

    it('strictly distinguishes Wizard Next buttons from Terminal Submit buttons', () => {
        document.body.innerHTML = `
            <form>
                <button type="button" id="next-btn">Save & Continue</button>
                <button type="submit" id="submit-btn">Submit Application</button>
            </form>
        `;
        const { nextButton, terminalSubmitButton } = classifyActionButtons(document);
        expect(nextButton?.id).toBe('next-btn');
        expect(terminalSubmitButton?.id).toBe('submit-btn');

        document.body.innerHTML = `
            <form>
                <button type="submit" id="final-apply">Apply Now</button>
            </form>
        `;
        const finalOnly = classifyActionButtons(document);
        expect(finalOnly.nextButton).toBeNull();
        expect(finalOnly.terminalSubmitButton?.id).toBe('final-apply');
    });

    it('matches normalized custom answers and discovers external ATS apply URLs', () => {
        const answers = [
            { normalized_key: 'authorized to work in the eu', answer_value: 'Yes' },
            { normalized_key: 'years of java experience', answer_value: '5' },
        ];
        expect(matchCustomAnswer('Are you legally authorized to work in the EU? *', answers)?.answer_value).toBe('Yes');

        document.body.innerHTML = `
            <main>
                <h1>Senior Java Engineer</h1>
                <a href="https://boards.greenhouse.io/acme/jobs/42">Apply on Company Site</a>
            </main>
        `;
        const target = discoverApplyTarget(document);
        expect(target.hasFormHere).toBe(false);
        expect(target.applyUrl).toBe('https://boards.greenhouse.io/acme/jobs/42');

        document.body.innerHTML = `
            <form>
                <input type="text" name="first_name" />
                <input type="email" name="email" />
            </form>
        `;
        expect(discoverApplyTarget(document).hasFormHere).toBe(true);

        document.body.innerHTML = `
            <div class="upload-dropzone">
                <label for="cv-file">Upload Resume</label>
                <input type="file" id="cv-file" style="opacity: 0;" />
            </div>
        `;
        expect(discoverApplyTarget(document).hasFormHere).toBe(true);

        const host = document.createElement('div');
        const shadow = host.attachShadow({ mode: 'open' });
        shadow.innerHTML = '<input type="email" name="candidate_email" />';
        document.body.replaceChildren(host);
        expect(discoverApplyTarget(document).hasFormHere).toBe(true);

        document.body.innerHTML = `
            <main>
                <h1>Complete your application</h1>
                <a id="continue-cta" href="https://smartapply.indeed.com/beta/indeedapply/form/contact-info">
                    Continue to contact information
                </a>
            </main>
        `;
        const preflightDiscovery = discoverApplyTarget(document, (el) => `#${el.id}`);
        expect(preflightDiscovery.hasFormHere).toBe(false);
        expect(preflightDiscovery.clickableSelector).toBe('#continue-cta');
        expect(classifyActionButtons(document).nextButton?.id).toBe('continue-cta');

        document.body.innerHTML = `
            <div class="awsm-job-form-inner">
                <form id="awsm-application-form">
                    <label for="awsm-applicant-name">Full Name *</label>
                    <input type="text" name="awsm_applicant_name" id="awsm-applicant-name" required />
                    <label for="awsm-applicant-email">Email *</label>
                    <input type="email" name="awsm_applicant_email" id="awsm-applicant-email" required />
                    <input name="awsm_form_privacy_policy" id="awsm_form_privacy_policy" value="yes" type="checkbox" required />
                    <label for="awsm_form_privacy_policy">By using this form you agree with the storage and handling of your data by this website. *</label>
                </form>
            </div>
        `;
        const consentCb = document.getElementById('awsm_form_privacy_policy');
        expect(fillCheckboxControl(consentCb, true)).toBe(true);
        expect(consentCb.checked).toBe(true);
    });
});
