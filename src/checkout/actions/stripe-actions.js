import Cookies from 'js-cookie';
import { isStripePaymentForm } from 'shared/utils';
import { ClaretyApi } from 'shared/utils/clarety-api';
import { getStripePaymentFormDetails } from 'shared/actions';
import { getCart, getCurrency, getSetting } from 'shared/selectors';
import { getPaymentPostData } from 'checkout/selectors';

export const makeGatewayV2StripeCheckoutPayment = (paymentData, paymentMethod) => {
  return async (dispatch, getState) => {
    const { stripe, elements } = paymentData;
    const state = getState();
    const cart = getCart(state);
    const currency = getCurrency(state);
    const cartJwt = getSetting(state, 'cartJwt');

    const elementsResult = await elements.submit();
    if (elementsResult.error) {
      return {
        validationErrors: [{ message: elementsResult.error.message }],
      }
    }

    const paymentSession = await ClaretyApi.createPaymentSession(cartJwt, paymentMethod.account, paymentMethod.type, currency.code);
    if (!paymentSession || !paymentSession.paymentIntentClientSecret) {
      return {
        validationErrors: [{ message: 'Something went wrong' }],
      }
    }

    // set payment status to 'processing'.
    const postData = getPaymentPostData(state);
    postData.clientStatus = 'processing';
    postData.type = 'gateway';
    postData.gatewayAccount = paymentMethod.account;
    postData.paymentCurrency = currency.code;
    postData.gatewayReference = paymentSession.paymentIntentId;
    postData.gatewayPaymentMethod = paymentMethod.type;
    if (isStripePaymentForm(paymentMethod)) {
      const stripePaymentFormDetails = getStripePaymentFormDetails(elementsResult);
      postData.gatewayPaymentMethod = stripePaymentFormDetails.paymentMethod;
      postData.walletType = stripePaymentFormDetails.walletType;
    }
    const processingPaymentResults = await ClaretyApi.post(`carts/${cart.cartUid}/payments/`, postData);
    const processingPaymentResult = processingPaymentResults[0];
    if (processingPaymentResult.status === 'error') {
      return {
        validationErrors: [{ message: 'Something went wrong' }],
      }
    }

    Cookies.set('jwtConfirm', cartJwt);
    Cookies.set('jwtConfirmSource', window.location.href);

    const confirmPageUrl = getSetting(state, 'confirmPageUrl') || 'shop-confirm.php';

    // NOTE: expect a redirect to happen during confirmPayment.
    // Any code after this will only be reached if there is an immediate error when confirming the payment.
    const result = await stripe.confirmPayment({
      elements,
      clientSecret: paymentSession.paymentIntentClientSecret,
      confirmParams: {
        return_url: confirmPageUrl,
      },
    });

    const validationErrors = [{
      message: result.error?.message || "An unexpected error occurred.",
    }];

    return { validationErrors };
  };
};
