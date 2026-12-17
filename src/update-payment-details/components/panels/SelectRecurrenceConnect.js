import { getFormData, getSetting } from 'shared/selectors';
import { updateAppSettings } from 'shared/actions';
import { updateFormData, setErrors } from 'form/actions';

export class SelectRecurrenceConnect {
  static mapStateToProps = (state) => {
    return {
      recurringDonations: getSetting(state, 'recurringDonations'),
      customerName: getSetting(state, 'customerName'),
      hasAuthError: getSetting(state, 'hasAuthError'),
      confirmStatus: getSetting(state, 'confirmStatus'),
      formData: getFormData(state),
    };
  };

  static actions = {
    onSubmit: () => async () => true,
    updateFormData: updateFormData,
    setErrors: setErrors,
    clearConfirmStatus: () => updateAppSettings({ confirmStatus: undefined }),
  };
}
