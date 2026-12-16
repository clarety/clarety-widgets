import Cookies from 'js-cookie';
import { isStripePaymentForm } from 'shared/utils';
import { ClaretyApi } from 'shared/utils/clarety-api';
import { getStripePaymentFormDetails } from 'shared/actions';
import { getCurrency, getSetting } from 'shared/selectors';
import { getUpdatePaymentDetailsPostData } from 'update-payment-details/selectors';

export const makeGatewayV2StripeUpdatePaymentDetails = (paymentData, paymentMethod) => {
  return async (dispatch, getState) => {
    const { stripe, elements } = paymentData;
    const state = getState();
    const currency = getCurrency(state);

    const elementsResult = await elements.submit();
    if (elementsResult.error) {
      return {
        validationErrors: [{ message: elementsResult.error.message }],
      }
    }

    // payment session.
    const sessionPostData = {
      gatewayAccount: paymentMethod.account,
      gatewayPaymentMethod: paymentMethod.type,
      currency: currency.code,
    };
    const response = await ClaretyApi.post('update-payment-details/payment-sessions', sessionPostData);
    if (!response || !response[0] || !response[0].setupIntentId) {
      return {
        validationErrors: [{ message: 'Something went wrong' }],
      }
    }
    const paymentSession = response[0];

    // create a pending customer payment.
    const postData = getUpdatePaymentDetailsPostData(state);
    postData.payment.clientStatus = 'processing';
    postData.payment.type = 'gateway';
    postData.payment.gatewayAccount = paymentMethod.account;
    postData.payment.currency = paymentData.currency;
    postData.payment.gatewayReference = paymentSession.setupIntentId;
    postData.payment.gatewayPaymentMethod = paymentMethod.type;
    if (isStripePaymentForm(paymentMethod)) {
      const stripePaymentFormDetails = getStripePaymentFormDetails(elementsResult);
      postData.payment.gatewayPaymentMethod = stripePaymentFormDetails.paymentMethod;
      postData.payment.walletType = stripePaymentFormDetails.walletType;
    }
    
    const processingPaymentResults = await ClaretyApi.post('update-payment-details/', postData);
    const processingPaymentResult = processingPaymentResults[0];
    if (processingPaymentResult.status === 'error') {
      return {
        validationErrors: [{ message: 'Something went wrong' }],
      }
    }

    const returnUrl = new URL(getSetting(state, 'confirmPageUrl'));
    returnUrl.searchParams.set('confirm-action-auth', processingPaymentResult.confirmActionAuth);
    returnUrl.searchParams.set('source-url', window.location.href);

    // NOTE: expect a redirect to happen during confirmPayment.
    // Any code after this will only be reached if there is an immediate error when confirming the payment.
    const result = await stripe.confirmSetup({
      elements,
      clientSecret: paymentSession.setupIntentClientSecret,
      confirmParams: {
        return_url: returnUrl.href,
      },
    });

    const validationErrors = [{
      message: result.error?.message || "An unexpected error occurred.",
    }];
    
    return { validationErrors };
  };
};
